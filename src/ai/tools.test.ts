import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractPmids,
  parseLfm3Output,
  sanitizeStreamingText,
  searchLiterature,
} from './tools.ts';
import type { LiteraturePaper } from '../types.ts';

test('parseLfm3Output extracts LFM3 XML tool call with string and array params', () => {
  const raw = `<think>I should zoom to the catalytic triad.</think>Let me show you the triad.
<tool_call>
<function=focus_region>
<parameter=region_id>
catalytic_triad
</parameter>
</function>
</tool_call>`;

  const parsed = parseLfm3Output(raw);
  assert.equal(parsed.thinking, 'I should zoom to the catalytic triad.');
  assert.equal(parsed.content, 'Let me show you the triad.');
  assert.equal(parsed.toolCalls.length, 1);
  assert.deepEqual(parsed.toolCalls[0], {
    name: 'focus_region',
    arguments: { region_id: 'catalytic_triad' },
  });
});

test('parseLfm3Output supports LFM2.5 tool_call_start format', () => {
  const raw = `Moving now.<|tool_call_start|>[focus_region(region_id="back_door"), set_visual_layers(show_ligand=false)]<|tool_call_end|>`;
  const parsed = parseLfm3Output(raw);
  assert.equal(parsed.content, 'Moving now.');
  assert.equal(parsed.toolCalls.length, 2);
  assert.deepEqual(parsed.toolCalls[0], { name: 'focus_region', arguments: { region_id: 'back_door' } });
  assert.deepEqual(parsed.toolCalls[1], { name: 'set_visual_layers', arguments: { show_ligand: false } });
});

test('parseLfm3Output coerces booleans, numbers, and JSON arrays', () => {
  const raw = `<tool_call>
<function=highlight_residues>
<parameter=residues>
["SER203", "HIS447", "GLU334"]
</parameter>
</function>
</tool_call>
<tool_call>
<function=set_visual_layers>
<parameter=show_ligand>
false
</parameter>
</function>
</tool_call>`;

  const parsed = parseLfm3Output(raw);
  assert.equal(parsed.toolCalls.length, 2);
  assert.deepEqual(parsed.toolCalls[0].arguments.residues, ['SER203', 'HIS447', 'GLU334']);
  assert.equal(parsed.toolCalls[1].arguments.show_ligand, false);
});

test('parseLfm3Output supports JSON fallback inside tool_call tags', () => {
  const raw = `<tool_call>{"name":"search_literature","arguments":{"query":"water bridge"}}</tool_call>`;
  const parsed = parseLfm3Output(raw);
  assert.equal(parsed.toolCalls.length, 1);
  assert.deepEqual(parsed.toolCalls[0], {
    name: 'search_literature',
    arguments: { query: 'water bridge' },
  });
});

test('sanitizeStreamingText hides in-progress thinking and both XML/LFM2.5 tool calls', () => {
  const s1 = sanitizeStreamingText('<think>drafting plan');
  assert.equal(s1.inThinking, true);
  assert.equal(s1.display, '');

  const s2 = sanitizeStreamingText('Checking structure...<tool_call><function=focus_region>');
  assert.equal(s2.inToolCall, true);
  assert.equal(s2.display, 'Checking structure...');

  const s3 = sanitizeStreamingText('Flying!<|tool_call_start|>[focus_region(');
  assert.equal(s3.inToolCall, true);
  assert.equal(s3.display, 'Flying!');
});

test('extractPmids pulls unique PMIDs from prose', () => {
  assert.deepEqual(
    extractPmids('See [PMID:23035744] and PMID: 1678899, also [PMID:23035744].'),
    ['23035744', '1678899'],
  );
});

test('searchLiterature ranks matching region highest and returns empty on out-of-domain queries', () => {
  const sample: LiteraturePaper[] = [
    {
      id: 'p1',
      pmid: '11111111',
      doi: null,
      title: 'Catalytic triad mechanics',
      authors: 'A',
      journal: 'JACS',
      year: '2002',
      url: 'https://pubmed.ncbi.nlm.nih.gov/11111111/',
      abstract: 'Ser203 and His447 relay protons.',
      keyTakeaway: 'Triad acylation barrier.',
      linkedRegions: ['catalytic_triad'],
      linkedResidues: ['SER203', 'HIS447'],
    },
    {
      id: 'p2',
      pmid: '22222222',
      doi: null,
      title: 'Donepezil crystal water network',
      authors: 'B',
      journal: 'J Med Chem',
      year: '2012',
      url: 'https://pubmed.ncbi.nlm.nih.gov/22222222/',
      abstract: 'Ordered water bridges N14 to Tyr337.',
      keyTakeaway: 'HOH931 stabilizes piperidine.',
      linkedRegions: ['water_bridges'],
      linkedResidues: ['TYR337', 'TYR341'],
    },
  ];

  const hits = searchLiterature(sample, 'water HOH931', 'water_bridges', 1);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].pmid, '22222222');

  const outOfScope = searchLiterature(sample, 'quantum blockchain lasagna', undefined, 3);
  assert.deepEqual(outOfScope, []);
});
