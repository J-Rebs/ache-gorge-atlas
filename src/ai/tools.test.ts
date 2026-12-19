import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  extractPmids,
  PLAIN_REGION_STORY,
  parseLfm3Output,
  sanitizeStreamingText,
  searchLiterature,
} from './tools.ts';
import { matchResidueRecords, partitionCitationSources } from './client.ts';
import type { AcheStructureData, LiteraturePaper, ProvenanceManifest, ScienceTelemetryData } from '../types.ts';

const dataDir = resolve(import.meta.dirname, '../../public/data');
const realLiterature: LiteraturePaper[] = JSON.parse(
  readFileSync(resolve(dataDir, 'literature.json'), 'utf-8'),
);
const realStructure: AcheStructureData = JSON.parse(
  readFileSync(resolve(dataDir, 'ache_4ey7.json'), 'utf-8'),
);
const realTelemetry: ScienceTelemetryData = JSON.parse(
  readFileSync(resolve(dataDir, 'science_telemetry.json'), 'utf-8'),
);
const realProvenance: ProvenanceManifest = JSON.parse(
  readFileSync(resolve(dataDir, 'provenance.json'), 'utf-8'),
);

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

test('parseLfm3Output supports LFM2.5 tool_call_start format including parens inside strings', () => {
  const raw = `Moving now.<|tool_call_start|>[focus_region(region_id="back_door"), search_literature(query="(R)-donepezil"), set_visual_layers(show_ligand=false)]<|tool_call_end|>`;
  const parsed = parseLfm3Output(raw);
  assert.equal(parsed.content, 'Moving now.');
  assert.equal(parsed.toolCalls.length, 3);
  assert.deepEqual(parsed.toolCalls[0], { name: 'focus_region', arguments: { region_id: 'back_door' } });
  assert.deepEqual(parsed.toolCalls[1], { name: 'search_literature', arguments: { query: '(R)-donepezil' } });
  assert.deepEqual(parsed.toolCalls[2], { name: 'set_visual_layers', arguments: { show_ligand: false } });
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

test('searchLiterature rejects adversarial out-of-domain queries on the REAL 12-paper bundle', () => {
  const badQueries: Array<[string, string | undefined]> = [
    ['My cat sat on the mat', undefined],
    ['What did Einstein publish in his 1905 paper?', undefined],
    ['quantum blockchain lasagna', 'overview'],
    ['What is quantum computing?', undefined],
    ['How does aspirin work for heart disease?', undefined],
    ['How does ibuprofen inhibit COX-2?', undefined],
  ];
  for (const [q, region] of badQueries) {
    const hits = searchLiterature(realLiterature, q, region, 3);
    assert.deepEqual(hits, [], `Expected [] for out-of-domain query "${q}" (region=${region}), got ${hits.map((h) => h.pmid)}`);
  }
});

test('searchLiterature returns exact verified papers for real AChE queries', () => {
  assert.ok(searchLiterature(realLiterature, 'room-temperature crystallography 6O4W', undefined, 3).some((p) => p.pmid === '31176713'));
  assert.ok(searchLiterature(realLiterature, 'CALM-AD agitation aggression', undefined, 3).some((p) => p.pmid === '17914039'));
  assert.ok(searchLiterature(realLiterature, 'back door Trp84', 'back_door', 3).some((p) => p.pmid === '8122110'));
  assert.ok(searchLiterature(realLiterature, '4EY7 HOH931 water bridge', 'water_bridges', 2).some((p) => p.pmid === '23035744'));
  assert.ok(searchLiterature(realLiterature, 'amyloid nucleation Inestrosa', 'pas_entrance', 2).some((p) => p.pmid === '8608006'));
});

test('citation partition separates answer citations from retrieved-only papers', () => {
  const cited = realLiterature.find((paper) => paper.pmid === '23035744')!;
  const retrieved = realLiterature.find((paper) => paper.pmid === '12197759')!;
  const result = partitionCitationSources('Structural context [PMID:23035744].', realLiterature, [cited, retrieved, cited]);
  assert.deepEqual(result.citedPmids, ['23035744']);
  assert.deepEqual(result.citedSources.map((paper) => paper.pmid), ['23035744']);
  assert.deepEqual(result.retrievedSources.map((paper) => paper.pmid), ['12197759']);
  assert.deepEqual(partitionCitationSources('PMID:999999', realLiterature, []).citedPmids, []);
});

test('residue matching validates IDs and supports numeric aliases', () => {
  const result = matchResidueRecords(realStructure.residues, ['ser-203', '203', '999999']);
  assert.deepEqual(result.matches.map((record) => record.id), ['SER203']);
  assert.deepEqual(result.invalid, ['999999']);
  assert.equal(matchResidueRecords(realStructure.residues, ['not-a-residue']).matches.length, 0);
});

test('water bridge plural queries retrieve the verified structure paper', () => {
  assert.ok(searchLiterature(realLiterature, 'water bridges', 'water_bridges', 2).some((paper) => paper.pmid === '23035744'));
});

test('story narrations cite verified sources without unsupported turnover figures', () => {
  for (const regionId of ['aromatic_gorge', 'acyl_pocket', 'catalytic_triad']) {
    const story = PLAIN_REGION_STORY[regionId];
    assert.ok(story.pmids && story.pmids.length > 0, `${regionId} needs a citation`);
    for (const pmid of story.pmids) {
      assert.ok(realLiterature.some((paper) => paper.pmid === pmid), `Unknown PMID:${pmid}`);
    }
  }
  assert.ok(!PLAIN_REGION_STORY.catalytic_triad.narration.includes('5,000'));
  assert.ok(!PLAIN_REGION_STORY.catalytic_triad.narration.includes('7,000'));
});

test('live static JSON schema integrity checks', () => {
  assert.equal(typeof realTelemetry.drug.exactMass, 'number');
  assert.equal(realTelemetry.drug.inChiKeyR, 'ADEBPBSSDYVVLD-HXUWFJFHSA-N');
  assert.ok(realTelemetry.drug.isomericSmilesR.includes('[C@H]'));
  assert.ok(realProvenance.builtUtc.length > 10);
  assert.equal(realLiterature.length, 14);
});
