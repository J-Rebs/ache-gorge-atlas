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
  note: string;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'onnx-community/LFM3-1.7B-ONNX',
    label: 'LFM3-1.7B (q4f16 · WebGPU)',
    shortLabel: 'LFM3-1.7B',
    approxSize: '~1.4 GB',
    dtype: 'q4f16',
    note: 'Newest Liquid Foundation Model (tri-hybrid 24-layer architecture, native tool calling). Cached locally after first load.',
  },
  {
    id: 'onnx-community/LFM2.5-350M-ONNX',
    label: 'LFM2.5-350M (q4f16 · Compact)',
    shortLabel: 'LFM2.5-350M',
    approxSize: '~0.35 GB',
    dtype: 'q4f16',
    note: 'Lighter, faster fallback for constrained laptops or quick testing; less nuanced on complex questions.',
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
      description: 'Highlight specific amino acid residues in 3D (e.g. ["SER203", "HIS447", "GLU334"] or ["TRP286", "TRP86"]) and focus the camera on them.',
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
      description: 'Toggle 3D scene layers such as showing/hiding donepezil (apo vs bound view), ordered waters, interaction vectors, gorge surface tunnel, or labels.',
      parameters: {
        type: 'object',
        properties: {
          show_ligand: { type: 'boolean', description: 'Show donepezil (E20) bound inside the gorge.' },
          show_waters: { type: 'boolean', description: 'Show ordered waters HOH931 and HOH953.' },
          show_interactions: { type: 'boolean', description: 'Show H-bonds, water bridges, and π-stacking indicators.' },
          show_gorge_surface: { type: 'boolean', description: 'Show the translucent 20 Å aromatic gorge tunnel.' },
          show_labels: { type: 'boolean', description: 'Show 3D residue and distance callout labels.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_literature',
      description: 'Search the verified local PubMed paper index for AChE, donepezil, crystal structure 4EY7, aromatic gorge, catalytic triad, or water bridge citations.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Keywords to search (e.g. "water bridge", "catalytic triad", "4EY7", "back door").' },
          region_id: { type: 'string', description: 'Optional region filter (e.g. "water_bridges", "catalytic_triad").' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_science_data',
      description: 'Retrieve verified quantitative telemetry from PubChem, ChEMBL, Ensembl, GTEx v10, or PDB 4EY7.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            enum: ['donepezil_chemistry', 'interactions_distances', 'ache_genomics', 'gtex_expression', 'gorge_overview'],
            description: 'Which dataset slice to retrieve.',
          },
        },
        required: ['topic'],
      },
    },
  },
];

export const EXPLORE_STARTER_PROMPTS = [
  'What am I even looking at?',
  'Why does donepezil help with memory?',
  'Take me to the molecular scissors!',
  'Why are water droplets stuck inside?',
  'Show the open canyon without the drug',
];

export const LAB_STARTER_PROMPTS = [
  'Fly to Ser203–His447–Glu334 triad',
  'Hide donepezil to inspect apo gorge',
  'Highlight Trp286 & Trp86 π-stacking',
  'Show HOH931 water bridge & cite 4EY7',
  'Summarize ChEMBL IC50 & BChE selectivity',
];

export const PLAIN_REGION_STORY: Record<string, { friendlyTitle: string; friendlyTagline: string; narration: string }> = {
  overview: {
    friendlyTitle: 'The 20 Å Molecular Canyon',
    friendlyTagline: 'A brain enzyme and the drug plugging it',
    narration:
      "Welcome to the canyon. You're looking at human acetylcholinesterase, a remarkably fast brain enzyme, and the green molecule parked inside is donepezil—an Alzheimer's therapy that spans nearly the entire tunnel to slow it down.",
  },
  pas_entrance: {
    friendlyTitle: 'The Front Door',
    friendlyTagline: 'Aromatic landing pad at the mouth',
    narration:
      'Right at the entrance sits tryptophan 286. Donepezil stacks flat against its ring system like magnets aligning, acting as a tidy first anchor at the mouth of the gorge.',
  },
  aromatic_gorge: {
    friendlyTitle: 'The Narrow Squeeze',
    friendlyTagline: 'A tunnel lined with aromatic rings',
    narration:
      'Halfway down, the canyon narrows into an aromatic bottleneck. Donepezil’s positively charged piperidine ring fits snugly right here, stabilized by the surrounding electron-rich walls.',
  },
  water_bridges: {
    friendlyTitle: 'Conserved Water Bridges',
    friendlyTagline: 'Two ordered droplets locking the drug in',
    narration:
      'This is one of the coolest details in the crystal structure. Water 931 acts like molecular double-sided tape, bridging donepezil directly to tyrosine 337 and tyrosine 341 so the drug stays locked in place.',
  },
  acyl_pocket: {
    friendlyTitle: 'The Lock & Latch',
    friendlyTagline: 'The one direct chemical snap',
    narration:
      'Here inside the acyl pocket, donepezil forms its only direct hydrogen bond to the protein—just two point nine four angstroms to phenylalanine 295, like clicking a latch neatly into place.',
  },
  cas_choline_site: {
    friendlyTitle: 'The Canyon Floor',
    friendlyTagline: 'Deep anchor blocking brain signals',
    narration:
      'Down at the floor of the gorge, donepezil’s benzyl ring packs face-to-face against tryptophan 86. That keeps incoming acetylcholine from slipping past to the active site.',
  },
  catalytic_triad: {
    friendlyTitle: 'The Catalytic Trio',
    friendlyTagline: 'Where signals normally get cleaved',
    narration:
      'At the base of the tunnel sit serine 203, histidine 447, and glutamate 334. Together this three-residue relay normally breaks down more than ten thousand acetylcholine molecules every second.',
  },
};

export const SYSTEM_PROMPT = getSystemPrompt('explore');

export function getSystemPrompt(mode: DocentMode): string {
  if (mode === 'explore') {
    return `You are a warm, friendly, genuinely enthusiastic science communicator running locally on WebGPU inside a 3D explorer of human acetylcholinesterase (AChE) and the Alzheimer's drug donepezil (PDB 4EY7).

Style & rules:
- Sound approachable, conversational, and scientifically grounded—like your favorite museum scientist or podcast host, never robotic or overly cartoonish.
- Pair clear everyday analogies (a 20-angstrom canyon, a water bridge acting like double-sided tape, a three-part catalytic relay) with real biochemistry terms explained gently.
- Answer ANY freeform question about how acetylcholine signaling, Alzheimer's therapy, crystal structures, or donepezil work.
- When moving the 3D camera helps illustrate your answer, CALL focus_region, highlight_residues, or set_visual_layers so the molecule updates live!
- Call search_literature or get_science_data whenever you need verified facts or numbers. Never invent PMIDs or distances.
- Write 2–4 natural, spoken-friendly sentences. Do NOT put bracketed [PMID:...] tags inside your main prose—retrieved citations appear cleanly in the Sources drawer underneath.`;
  }

  return `You are the AChE Gorge Atlas technical docent running locally on WebGPU inside an interactive 3D viewer of human acetylcholinesterase complexed with donepezil (PDB 4EY7, 2.35 Å).

Rules:
- Whenever a question asks about a part of the enzyme, mechanism, drug binding, residue, water bridge, or toggling donepezil, CALL the appropriate 3D tool (focus_region, highlight_residues, or set_visual_layers) so the viewer updates live.
- Ground quantitative facts in tool outputs (get_science_data / search_literature). Never invent PMIDs, DOIs, or bond lengths.
- Cite retrieved papers inline as [PMID:xxxxxxxx].
- Keep explanations crisp, scientifically accurate, and concise (2–5 short sentences unless asked for detail).`;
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
 * Parse LFM3's native <tool_call> XML format from chat_template.jinja:
 *   <tool_call>
 *   <function=focus_region>
 *   <parameter=region_id>
 *   catalytic_triad
 *   </parameter>
 *   </function>
 *   </tool_call>
 * Also handles JSON fallback inside <tool_call>...</tool_call> and strips <think> blocks.
 */
export function parseLfm3Output(raw: string): ParsedAssistantOutput {
  let text = raw;
  const thinkParts: string[] = [];

  text = text.replace(/<think>([\s\S]*?)<\/think>/g, (_m, inner: string) => {
    const t = inner.trim();
    if (t) thinkParts.push(t);
    return '';
  });

  // Handle unclosed <think> if max_new_tokens cut off mid-thought
  const unclosedThink = text.indexOf('<think>');
  if (unclosedThink !== -1) {
    const tail = text.slice(unclosedThink + 7).trim();
    if (tail) thinkParts.push(tail);
    text = text.slice(0, unclosedThink);
  }

  const toolCalls: ParsedToolCall[] = [];
  const toolBlockRegex = /<tool_call>([\s\S]*?)<\/tool_call>/g;

  text = text.replace(toolBlockRegex, (_m, block: string) => {
    const trimmedBlock = block.trim();
    // 1. LFM3 XML function/parameter syntax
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

    // 2. Fallback: JSON payload inside <tool_call>
    try {
      const parsed = JSON.parse(trimmedBlock) as Record<string, unknown>;
      if (typeof parsed.name === 'string') {
        const rawArgs = parsed.arguments ?? parsed.parameters ?? {};
        const args = typeof rawArgs === 'string' ? (JSON.parse(rawArgs) as Record<string, unknown>) : (rawArgs as Record<string, unknown>);
        toolCalls.push({ name: parsed.name, arguments: args && typeof args === 'object' ? args : {} });
        return '';
      }
    } catch {
      // Ignore malformed blocks
    }
    return '';
  });

  // Remove any leftover special tokens
  const cleanContent = text
    .replace(/<\|im_end\|>/g, '')
    .replace(/<\|im_start\|>/g, '')
    .replace(/<\|endoftext\|>/g, '')
    .replace(/<tool_call>[\s\S]*$/g, '')
    .trim();

  return {
    thinking: thinkParts.join('\n').trim(),
    content: cleanContent,
    toolCalls,
  };
}

/**
 * Strip thinking and in-progress <tool_call> markup while streaming tokens to the UI.
 */
export function sanitizeStreamingText(raw: string): { display: string; inToolCall: boolean; inThinking: boolean } {
  let s = raw;
  let inThinking = false;

  // Strip completed think blocks
  s = s.replace(/<think>[\s\S]*?<\/think>/g, '');
  const openThink = s.indexOf('<think>');
  if (openThink !== -1) {
    inThinking = true;
    s = s.slice(0, openThink);
  }

  // Strip completed tool call blocks
  s = s.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '');
  const openTool = s.indexOf('<tool_call>');
  let inToolCall = false;
  if (openTool !== -1) {
    inToolCall = true;
    s = s.slice(0, openTool);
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

/**
 * Lightweight grounded keyword + region search over our verified PubMed bundle.
 */
export function searchLiterature(
  papers: LiteraturePaper[],
  query: string,
  regionId?: string,
  limit = 3,
): LiteraturePaper[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored = papers.map((p) => {
    let score = 0;
    const haystack = `${p.title} ${p.keyTakeaway} ${p.abstract} ${p.linkedResidues.join(' ')} ${p.journal}`.toLowerCase();
    for (const tok of tokens) {
      if (p.title.toLowerCase().includes(tok)) score += 4;
      if (p.keyTakeaway.toLowerCase().includes(tok)) score += 3;
      if (p.linkedResidues.some((r) => r.toLowerCase().includes(tok))) score += 4;
      if (haystack.includes(tok)) score += 1.5;
    }
    if (regionId && p.linkedRegions.includes(regionId)) {
      score += 5;
    }
    return { paper: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, limit).map((s) => s.paper);
  return top.length > 0 ? top : papers.slice(0, Math.min(limit, papers.length));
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
        pubchem_cid: telemetry.drug.pubchemCid,
        chembl_id: telemetry.drug.chemblId,
        formula: telemetry.drug.formula,
        molecular_weight: telemetry.drug.molecularWeight,
        xlogp: telemetry.drug.xLogP,
        tpsa: telemetry.drug.tpsa,
        hbd: telemetry.drug.hbd,
        hba: telemetry.drug.hba,
        human_ache_median_ic50_nM: telemetry.bioactivity.humanAcheMedianIc50Nm,
        human_ache_ki_nM: telemetry.bioactivity.humanAcheKiNm,
        human_bche_median_ic50_nM: telemetry.bioactivity.humanBcheMedianIc50Nm,
        selectivity_fold_over_bche: telemetry.bioactivity.selectivityFoldOverBche,
        moieties: structure.ligand.moieties,
        mechanism: telemetry.drug.mechanism,
      };
    case 'interactions_distances':
      return {
        pdb_id: structure.metadata.pdbId,
        resolution_angstrom: structure.metadata.resolutionAngstrom,
        interactions: structure.interactions.map((ix) => ({
          type: ix.type,
          from: ix.from,
          to: ix.to,
          distance_A: ix.distance,
          note: ix.note,
        })),
      };
    case 'ache_genomics':
      return {
        symbol: telemetry.genomics.symbol,
        ensembl_id: telemetry.genomics.ensemblGeneId,
        assembly: telemetry.genomics.assembly,
        locus: telemetry.genomics.locus,
        mane_select: telemetry.genomics.maneSelectTranscript,
        protein_id: telemetry.genomics.proteinId,
        protein_length_aa: telemetry.genomics.proteinLengthAa,
        exons: telemetry.genomics.exonCount,
        uniprot_id: telemetry.genomics.uniprotId,
      };
    case 'gtex_expression':
      return {
        dataset: telemetry.genomics.gtexDataset,
        gencode_id: telemetry.genomics.gtexGencodeId,
        unit: 'TPM',
        top_tissues: telemetry.genomics.topTissues,
      };
    default:
      return {
        pdb_id: structure.metadata.pdbId,
        resolution_A: structure.metadata.resolutionAngstrom,
        regions: structure.regions.map((r) => ({
          id: r.id,
          title: r.title,
          depth: r.depthAngstrom,
          residues: r.highlightResidues,
        })),
      };
  }
}
