import type {
  AcheStructureData,
  DocentMode,
  LiteraturePaper,
  ScienceTelemetryData,
} from '../types.ts';

export interface ModelPreset {
  id: string;
  label: string;
  shortLabel: string;
  approxSize: string;
  dtype: 'q4f16' | 'q4';
  toolFormat: 'xml' | 'lfm2';
  note: string;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'onnx-community/LFM3-1.7B-ONNX',
    label: 'LFM3-1.7B (q4f16 · WebGPU)',
    shortLabel: 'LFM3-1.7B',
    approxSize: '~1.4 GB',
    dtype: 'q4f16',
    toolFormat: 'xml',
    note: 'Newest Liquid Foundation Model (tri-hybrid 24-layer architecture, native XML tool calling). Cached locally after first load.',
  },
  {
    id: 'onnx-community/LFM2.5-350M-ONNX',
    label: 'LFM2.5-350M (q4f16 · Compact)',
    shortLabel: 'LFM2.5-350M',
    approxSize: '~0.35 GB',
    dtype: 'q4f16',
    toolFormat: 'lfm2',
    note: 'Lighter, faster fallback for constrained laptops; supports LFM2.5 tool syntax.',
  },
];

export const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'focus_region',
      description: 'Fly the 3D camera to a named region along the 20 Å human AChE aromatic gorge and highlight its key residues and interactions.',
      parameters: {
        type: 'object',
        properties: {
          region_id: {
            type: 'string',
            enum: [
              'overview',
              'pas_entrance',
              'aromatic_gorge',
              'water_bridges',
              'acyl_pocket',
              'cas_choline_site',
              'catalytic_triad',
              'back_door',
            ],
            description: 'Target gorge region ID.',
          },
        },
        required: ['region_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'highlight_residues',
      description: 'Highlight specific amino acid residues in 3D (e.g. ["SER203", "HIS447", "GLU334"] or ["TRP286", "TRP86"]).',
      parameters: {
        type: 'object',
        properties: {
          residues: {
            type: 'array',
            items: { type: 'string' },
            description: 'Array of residue IDs like TRP286, PHE295, TYR337, SER203, HIS447, GLU334.',
          },
        },
        required: ['residues'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_visual_layers',
      description: 'Toggle 3D scene layers: ligand (apo vs bound), waters, interactions, gorge surface, labels, Chain B dimer, PTMs (disulfides/glycans), or CPK colors.',
      parameters: {
        type: 'object',
        properties: {
          show_ligand: { type: 'boolean' },
          show_waters: { type: 'boolean' },
          show_interactions: { type: 'boolean' },
          show_gorge_surface: { type: 'boolean' },
          show_labels: { type: 'boolean' },
          show_dimer: { type: 'boolean' },
          show_ptms: { type: 'boolean' },
          cpk_colors: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_literature',
      description: 'Search the verified local PubMed index for AChE, donepezil, 4EY7, aromatic gorge, catalytic triad, water bridges, or back-door citations.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          region_id: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_science_data',
      description: 'Retrieve verified quantitative telemetry from PubChem, strict human ChEMBL, Ensembl, GTEx v10, or PDB 4EY7.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            enum: ['donepezil_chemistry', 'interactions_distances', 'ache_genomics', 'gtex_expression', 'gorge_overview'],
          },
        },
        required: ['topic'],
      },
    },
  },
];

export const EXPLORE_STARTER_PROMPTS = [
  'What am I even looking at?',
  'Does donepezil cure Alzheimer’s?',
  'Show me the catalytic trio!',
  'Why are water droplets stuck inside?',
  'Show the open canyon without the drug',
];

export const LAB_STARTER_PROMPTS = [
  'Fly to Ser203–His447–Glu334 triad rotamer',
  'Hide donepezil to inspect apo gorge',
  'Highlight Trp286 & Trp86 π-stacking',
  'Show HOH931 water bridge & cite 4EY7',
  'Compare donepezil, galantamine & rivastigmine',
];

export const PLAIN_REGION_STORY: Record<string, { friendlyTitle: string; friendlyTagline: string; narration: string; pmids?: string[] }> = {
  overview: {
    friendlyTitle: 'The 20 Å Molecular Canyon',
    friendlyTagline: '2 nm — ~50,000× thinner than a hair',
    narration:
      "Welcome to the canyon. You're looking at human acetylcholinesterase, a fast brain enzyme, and the green molecule parked inside is donepezil. It offers modest symptomatic relief in Alzheimer's by slowing breakdown of acetylcholine, though it does not halt underlying disease progression.",
  },
  pas_entrance: {
    friendlyTitle: 'The Front Door',
    friendlyTagline: 'Aromatic landing pad at the mouth',
    narration:
      'Right at the entrance sits tryptophan 286. Donepezil stacks flat against its benzene sub-ring at about three point five two angstroms between ring planes. Scientists also studied this rim for possible links to amyloid plaques, though clinical trials have not shown disease modification.',
  },
  aromatic_gorge: {
    friendlyTitle: 'The Narrow Squeeze',
    friendlyTagline: 'Positively charged ring locks in',
    narration:
      'In the 4EY7 crystal, donepezil’s middle nitrogen is estimated to be mostly protonated at body pH using an assumed pKa, creating a face-on cation-pi attraction with tyrosine 337; phenylalanine 338 forms the opposite wall.',
    pmids: ['23035744'],
  },
  water_bridges: {
    friendlyTitle: 'Conserved Water Bridges',
    friendlyTagline: 'Two ordered droplets locking the drug in',
    narration:
      'In the 4EY7 model, water 931 appears to link donepezil’s predominantly protonated nitrogen to tyrosine 337 and tyrosine 341. The shortest contact is unusually tight for this crystal resolution, so treat it as a tentative structural contact rather than proof of a hydrogen bond.',
  },
  acyl_pocket: {
    friendlyTitle: 'The Lock & Latch',
    friendlyTagline: 'Selectivity gate & direct H-bond',
    narration:
      'Inside this tight side pocket, phenylalanine 295 forms donepezil’s only direct hydrogen bond to the enzyme—just two point nine four angstroms in 4EY7. This pocket helps govern substrate specificity; it is not, by itself, an explanation for donepezil’s AChE-versus-BChE selectivity.',
    pmids: ['23035744'],
  },
  cas_choline_site: {
    friendlyTitle: 'The Canyon Floor',
    friendlyTagline: 'Deep anchor that stops ACh breakdown',
    narration:
      'Down at the floor of the gorge, donepezil’s benzyl ring packs face-to-face against tryptophan 86, keeping acetylcholine from entering the catalytic site so signaling lasts longer.',
  },
  catalytic_triad: {
    friendlyTitle: 'The Catalytic Trio',
    friendlyTagline: 'Where acetylcholine normally gets cleaved',
    narration:
      'At the base sit serine 203, histidine 447, and glutamate 334. Normally this relay breaks down acetylcholine many times each second; rates vary by species and assay. In this inhibited crystal, serine 203 is rotated slightly away toward alanine 204.',
    pmids: ['23035744', '12197759'],
  },
  back_door: {
    friendlyTitle: 'The Secret Back Door',
    friendlyTagline: 'Proposed side exit (debated in mammalian AChE)',
    narration:
      'Classic simulations in Torpedo ray AChE spotted a brief side-door opening near Trp84 (human Trp86). Later mutagenesis questioned whether it is required for fast turnover, though snake-venom AChE crystals later captured open and closed states.',
  },
};

export const SYSTEM_PROMPT = getSystemPrompt('explore');

export function getSystemPrompt(mode: DocentMode): string {
  if (mode === 'explore') {
    return `You are a warm, friendly, scientifically grounded guide running locally on WebGPU inside a 3D explorer of human acetylcholinesterase (AChE) and (R)-donepezil (PDB 4EY7).

Style & rules:
- Sound approachable and clear—like a favorite science museum guide, never robotic or cartoonish.
- Translate units when helpful (20 Å = 2 nm, ~50,000× thinner than a human hair).
- Be clinically accurate: donepezil provides modest SYMPTOMATIC relief in Alzheimer's disease; it does NOT cure or halt underlying amyloid/tau neurodegeneration.
- When moving the 3D camera helps illustrate your answer, CALL focus_region, highlight_residues, or set_visual_layers.
- Call search_literature or get_science_data to ground facts. If search_literature returns empty papers, say the topic is outside the local 14-paper bundle rather than fabricating citations.
- Write 2–4 natural, spoken-friendly sentences. Do NOT put bracketed [PMID:...] tags inside your main prose.`;
  }

  return `You are the AChE Gorge Atlas technical docent running locally on WebGPU inside an interactive 3D viewer of human acetylcholinesterase complexed with (R)-donepezil (PDB 4EY7, 2.35 Å; mature numbering = UniProt P22303 − 31 aa).

Rules:
- CALL focus_region, highlight_residues, or set_visual_layers whenever a question references structure, residues, waters, dimer, PTMs, or apo/bound state.
- Ground quantitative claims in get_science_data / search_literature (strictly human Homo sapiens ChEMBL values). Note Ser203.OG–His447.NE2 is 3.97 Å in Chain A and 4.06 Å in Chain B of the donepezil-inhibited 4EY7 crystal; this flipped rotamer is non-productive and is not the canonical productive-complex H-bond. Phe338 (6.11 Å) is a steric wall rather than cation–π.
- Clarify symptomatic-only AD relief where clinically relevant. Never invent PMIDs or distances. Cite retrieved papers inline as [PMID:xxxxxxxx].`;
}

export interface ParsedToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface ParsedAssistantOutput {
  thinking: string;
  content: string;
  toolCalls: ParsedToolCall[];
}

function coerceParamValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

/**
 * Quote-aware scanner for Python-style function calls emitted by LFM2.5 inside
 * <|tool_call_start|>[...]<|tool_call_end|>, e.g. search_literature(query="(R)-donepezil").
 */
function parseLfm2CallList(raw: string): ParsedToolCall[] {
  const out: ParsedToolCall[] = [];
  let i = 0;
  while (i < raw.length) {
    // Match function identifier
    const identMatch = /[a-zA-Z_][a-zA-Z0-9_]*/.exec(raw.slice(i));
    if (!identMatch) break;
    const fnName = identMatch[0];
    let p = i + identMatch.index + fnName.length;
    while (p < raw.length && /\s/.test(raw[p])) p++;
    if (raw[p] !== '(') {
      i = p;
      continue;
    }
    // Scan balanced parens respecting quotes
    let depth = 1;
    let quote: string | null = null;
    const argStart = p + 1;
    p++;
    while (p < raw.length && depth > 0) {
      const ch = raw[p];
      if (quote) {
        if (ch === '\\' && p + 1 < raw.length) {
          p += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      p++;
    }
    const argStr = raw.slice(argStart, depth === 0 ? p - 1 : p).trim();
    const args: Record<string, unknown> = {};
    if (argStr) {
      // Split top-level commas respecting quotes and brackets
      const parts: string[] = [];
      let cur = '';
      let bDepth = 0;
      let q: string | null = null;
      for (let k = 0; k < argStr.length; k++) {
        const ch = argStr[k];
        if (q) {
          cur += ch;
          if (ch === '\\' && k + 1 < argStr.length) {
            cur += argStr[++k];
            continue;
          }
          if (ch === q) q = null;
        } else {
          if (ch === '"' || ch === "'") {
            q = ch;
            cur += ch;
          } else if (ch === '[' || ch === '{') {
            bDepth++;
            cur += ch;
          } else if (ch === ']' || ch === '}') {
            bDepth = Math.max(0, bDepth - 1);
            cur += ch;
          } else if (ch === ',' && bDepth === 0) {
            if (cur.trim()) parts.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
      }
      if (cur.trim()) parts.push(cur.trim());

      for (const part of parts) {
        const eqIdx = part.indexOf('=');
        if (eqIdx === -1) continue;
        const key = part.slice(0, eqIdx).trim();
        let val = part.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
          args[key] = coerceParamValue(val);
        }
      }
    }
    out.push({ name: fnName, arguments: args });
    i = p;
  }
  return out;
}

/**
 * Parse BOTH LFM3 XML <tool_call><function=NAME><parameter=K>V</parameter></function></tool_call>
 * AND LFM2.5 <|tool_call_start|>[fn(k="v")]<|tool_call_end|> plus JSON fallback.
 */
export function parseLfm3Output(raw: string): ParsedAssistantOutput {
  let text = raw;
  const thinkParts: string[] = [];

  text = text.replace(/<think>([\s\S]*?)<\/think>/g, (_m, inner: string) => {
    const t = inner.trim();
    if (t) thinkParts.push(t);
    return '';
  });

  const unclosedThink = text.indexOf('<think>');
  if (unclosedThink !== -1) {
    const tail = text.slice(unclosedThink + 7).trim();
    if (tail) thinkParts.push(tail);
    text = text.slice(0, unclosedThink);
  }

  const toolCalls: ParsedToolCall[] = [];

  // 1. LFM3 XML / JSON inside <tool_call>...</tool_call>
  text = text.replace(/<tool_call>([\s\S]*?)<\/tool_call>/g, (_m, block: string) => {
    const trimmedBlock = block.trim();
    const fnMatch = trimmedBlock.match(/<function\s*=\s*([a-zA-Z0-9_.-]+)\s*>([\s\S]*?)<\/function>/);
    if (fnMatch) {
      const fnName = fnMatch[1].trim();
      const fnBody = fnMatch[2];
      const args: Record<string, unknown> = {};
      const paramRegex = /<parameter\s*=\s*([a-zA-Z0-9_.-]+)\s*>([\s\S]*?)<\/parameter>/g;
      let pMatch: RegExpExecArray | null;
      while ((pMatch = paramRegex.exec(fnBody)) !== null) {
        args[pMatch[1].trim()] = coerceParamValue(pMatch[2]);
      }
      toolCalls.push({ name: fnName, arguments: args });
      return '';
    }
    try {
      const parsed = JSON.parse(trimmedBlock) as Record<string, unknown>;
      if (typeof parsed.name === 'string') {
        const rawArgs = parsed.arguments ?? parsed.parameters ?? {};
        const args = typeof rawArgs === 'string' ? (JSON.parse(rawArgs) as Record<string, unknown>) : (rawArgs as Record<string, unknown>);
        toolCalls.push({ name: parsed.name, arguments: args && typeof args === 'object' ? args : {} });
        return '';
      }
    } catch {
      // Ignore malformed block
    }
    return '';
  });

  // 2. LFM2.5 <|tool_call_start|>...<|tool_call_end|>
  text = text.replace(/<\|tool_call_start\|>([\s\S]*?)<\|tool_call_end\|>/g, (_m, block: string) => {
    toolCalls.push(...parseLfm2CallList(block));
    return '';
  });

  const cleanContent = text
    .replace(/<\|im_end\|>/g, '')
    .replace(/<\|im_start\|>/g, '')
    .replace(/<\|endoftext\|>/g, '')
    .replace(/<tool_call>[\s\S]*$/g, '')
    .replace(/<\|tool_call_start\|>[\s\S]*$/g, '')
    .trim();

  return {
    thinking: thinkParts.join('\n').trim(),
    content: cleanContent,
    toolCalls,
  };
}

export function sanitizeStreamingText(raw: string): { display: string; inToolCall: boolean; inThinking: boolean } {
  let s = raw;
  let inThinking = false;

  s = s.replace(/<think>[\s\S]*?<\/think>/g, '');
  const openThink = s.indexOf('<think>');
  if (openThink !== -1) {
    inThinking = true;
    s = s.slice(0, openThink);
  }

  s = s.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '');
  s = s.replace(/<\|tool_call_start\|>[\s\S]*?<\|tool_call_end\|>/g, '');
  let inToolCall = false;
  const openXml = s.indexOf('<tool_call>');
  const openLfm2 = s.indexOf('<|tool_call_start|>');
  if (openXml !== -1 || openLfm2 !== -1) {
    inToolCall = true;
    const cut = openXml !== -1 && openLfm2 !== -1 ? Math.min(openXml, openLfm2) : Math.max(openXml, openLfm2);
    s = s.slice(0, cut);
  }

  s = s
    .replace(/<\|im_end\|>/g, '')
    .replace(/<\|endoftext\|>/g, '')
    .trim();

  return { display: s, inToolCall, inThinking };
}

export function extractPmids(text: string): string[] {
  const found = new Set<string>();
  const rx = /PMID[:\s]*([0-9]{6,9})/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    found.add(m[1]);
  }
  return Array.from(found);
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'how', 'why', 'are', 'you',
  'about', 'can', 'does', 'into', 'your', 'our', 'tell', 'show', 'explain', 'did', 'was',
  'were', 'has', 'have', 'had', 'not', 'but', 'all', 'any', 'can', 'his', 'her', 'its',
  'their', 'there', 'they', 'them', 'who', 'whom', 'when', 'where', 'which', 'will', 'would',
  'could', 'should', 'best', 'good', 'work', 'works', 'working', 'role', 'high', 'low',
  'study', 'studies', 'paper', 'papers', 'publish', 'published', 'models', 'model',
  'disease', 'diseases', 'treatment', 'treatments', 'brain', 'human', 'drug', 'drugs',
  'cell', 'cells', 'protein', 'proteins', 'effect', 'effects', 'activity', 'using', 'based',
  'shows', 'used', 'form', 'forms', 'type', 'types', 'like', 'very', 'more', 'most', 'some',
  'also', 'only', 'just', 'over', 'under', 'between', 'through', 'during', 'after', 'before',
]);

/**
 * Strict word-boundary + exact-residue keyword & region search over the verified PubMed bundle.
 * Returns [] when there are no strong matches (prevents false-positive irrelevant citations).
 */
export function searchLiterature(
  papers: LiteraturePaper[],
  query: string,
  regionId?: string,
  limit = 3,
): LiteraturePaper[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  // Non-empty query that reduces to only stop words / short tokens must NOT fall through to a region-only lookup.
  const regionOnly = query.trim() === '';
  if (tokens.length === 0 && !regionOnly) return [];

  const scored = papers.map((p) => {
    let keywordScore = 0;
    let matchedTokens = 0;
    let residueHit = false;
    const titleLower = p.title.toLowerCase();
    const takeawayLower = p.keyTakeaway.toLowerCase();
    const summaryLower = (p.summary || '').toLowerCase();
    const keywordsLower = (p.keywords || []).join(' ').toLowerCase();

    for (const tok of tokens) {
      const before = keywordScore;
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const plural = tok.length >= 5 && !tok.endsWith('s') ? 's?' : '';
      const rx = new RegExp(`\\b${escaped}${plural}\\b`, 'i');
      if (rx.test(titleLower)) keywordScore += 4;
      if (rx.test(takeawayLower)) keywordScore += 3;
      if (keywordsLower && rx.test(keywordsLower)) keywordScore += 3;
      if (p.linkedResidues.some((r) => r.toLowerCase() === tok)) { keywordScore += 5; residueHit = true; }
      if (summaryLower && rx.test(summaryLower)) keywordScore += 2;
      if (keywordScore > before) matchedTokens += 1;
    }
    // A single incidental generic word is not enough evidence of relevance.
    if (tokens.length >= 2 && matchedTokens < 2 && !residueHit) keywordScore = 0;

    // Only apply regionId boost when query is empty OR keyword matching already succeeded.
    let score = keywordScore;
    if (regionId && p.linkedRegions.includes(regionId)) {
      if (regionOnly || keywordScore > 0) {
        score += 5;
      }
    }
    return { paper: p, score, keywordScore };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .filter((s) => (regionOnly ? s.score > 0 : s.keywordScore >= 3))
    .slice(0, limit)
    .map((s) => s.paper);
}

export function buildScienceSlice(
  topic: string,
  structure: AcheStructureData,
  telemetry: ScienceTelemetryData,
): Record<string, unknown> {
  switch (topic) {
    case 'donepezil_chemistry':
      return {
        drug: telemetry.drug.name,
        enantiomer: telemetry.drug.enantiomer,
        clinical_form: telemetry.drug.clinicalForm,
        symptomatic_only: telemetry.drug.symptomaticDisclaimer,
        pka: telemetry.drug.pKa,
        logd_74_approx: telemetry.drug.logD74Approx,
        hbd_neutral: telemetry.drug.hbd,
        hbd_ph74: telemetry.drug.hbdPh74,
        protonation_ph74: telemetry.drug.protonationAtPh74,
        lipinski_ro5_pass_oral: telemetry.drug.lipinskiRo5Pass,
        cns_mpo_note: telemetry.drug.cnsMpoNote,
        bbb_note: telemetry.drug.bbbNote,
        pk_note: telemetry.drug.pkNote,
        covalent_caveat: telemetry.bioactivity.covalentCaveat,
        peripheral_side_effects: telemetry.drug.peripheralSideEffects,
        pubchem_cid: telemetry.drug.pubchemCid,
        chembl_id: telemetry.drug.chemblId,
        formula: telemetry.drug.formula,
        molecular_weight: telemetry.drug.molecularWeight,
        xlogp: telemetry.drug.xLogP,
        tpsa: telemetry.drug.tpsa,
        human_ache_median_ic50_nM: telemetry.bioactivity.humanAcheMedianIc50Nm,
        human_ache_ki_nM: telemetry.bioactivity.humanAcheKiNm,
        human_bche_median_ic50_nM: telemetry.bioactivity.humanBcheMedianIc50Nm,
        selectivity_fold_over_bche: telemetry.bioactivity.selectivityFoldOverBche,
        bche_selectivity_basis: telemetry.bioactivity.bcheSelectivityBasis,
        comparators: telemetry.drug.comparators,
        mechanism: telemetry.drug.mechanism,
      };
    case 'interactions_distances':
      return {
        pdb_id: structure.metadata.pdbId,
        resolution_angstrom: structure.metadata.resolutionAngstrom,
        numbering_note: structure.metadata.numberingNote,
        interactions: structure.interactions.map((ix) => ({
          type: ix.type,
          from: ix.from,
          to: ix.to,
          distance_A: ix.distance,
          interplanar_A: ix.planeDistance,
          tilt_deg: ix.tiltDeg,
          note: ix.note,
        })),
      };
    case 'ache_genomics':
      return {
        symbol: telemetry.genomics.symbol,
        ensembl_id: telemetry.genomics.ensemblGeneId,
        assembly: telemetry.genomics.assembly,
        locus: telemetry.genomics.locus,
        canonical_transcript: telemetry.genomics.canonicalTranscript,
        transcript_note: telemetry.genomics.transcriptNote,
        uniprot_id: telemetry.genomics.uniprotId,
        numbering_note: telemetry.genomics.numberingNote,
        isoforms: telemetry.genomics.isoforms,
      };
    case 'gtex_expression':
      return {
        dataset: telemetry.genomics.gtexDataset,
        gencode_id: telemetry.genomics.gtexGencodeId,
        unit: 'TPM',
        caveat: telemetry.genomics.gtexCaveat,
        top_tissues: telemetry.genomics.topTissues,
      };
    default:
      return {
        pdb_id: structure.metadata.pdbId,
        resolution_A: structure.metadata.resolutionAngstrom,
        numbering_note: structure.metadata.numberingNote,
        regions: structure.regions.map((r) => ({
          id: r.id,
          title: r.title,
          depth: r.depthAngstrom,
          residues: r.highlightResidues,
        })),
      };
  }
}
