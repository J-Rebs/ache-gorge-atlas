export type Vec3 = [number, number, number];

export type ResidueRole = 'pas' | 'gorge' | 'acyl' | 'cas' | 'oxyanion' | 'triad';

export type MoietyId = 'indanone' | 'piperidine' | 'benzyl' | 'linker';

export type InteractionType = 'hbond' | 'water_bridge' | 'pi_stack' | 'cation_pi' | 'triad_relay';

export type ThemeFamily = 'verde' | 'azulejo';
export type ColorMode = 'light' | 'dark';
export type ThemeKey = `${ThemeFamily}-${ColorMode}`;

export interface BackbonePoint {
  resi: number;
  resn: string;
  ss: 'H' | 'E' | 'C';
  pos: Vec3;
}

export interface AtomRecord {
  name: string;
  elem: string;
  pos: Vec3;
  moiety?: MoietyId;
}

export interface ResidueRecord {
  id: string;
  resi: number;
  resn: string;
  label: string;
  role: ResidueRole;
  note: string;
  center: Vec3;
  ca: Vec3;
  atoms: AtomRecord[];
  bonds: [number, number][];
}

export interface MoietyInfo {
  id: Exclude<MoietyId, 'linker'>;
  name: string;
  targetSite: string;
  description: string;
}

export interface LigandRecord {
  id: string;
  name: string;
  atoms: AtomRecord[];
  bonds: [number, number][];
  moieties: MoietyInfo[];
}

export interface WaterRecord {
  id: string;
  resi: number;
  pos: Vec3;
  shell: 1 | 2;
  note: string;
}

export interface InteractionRecord {
  id: string;
  type: InteractionType;
  from: string;
  to: string;
  p1: Vec3;
  p2: Vec3;
  distance: number;
  note: string;
  n1?: Vec3;
  n2?: Vec3;
}

export interface GorgeRegion {
  id: string;
  title: string;
  depthAngstrom: string;
  subtitle: string;
  summary: string;
  cameraPos: Vec3;
  target: Vec3;
  highlightResidues: string[];
  highlightMoieties: Exclude<MoietyId, 'linker'>[];
  interactionTypes: InteractionType[];
}

export interface AcheStructureData {
  metadata: {
    pdbId: string;
    title: string;
    method: string;
    resolutionAngstrom: number;
    chain: string;
    ligandId: string;
    ligandName: string;
    backboneCount: number;
    originOffset: Vec3;
    rcsbUrl: string;
  };
  backbone: BackbonePoint[];
  residues: ResidueRecord[];
  ligand: LigandRecord;
  waters: WaterRecord[];
  interactions: InteractionRecord[];
  gorgeAxis: Vec3[];
  regions: GorgeRegion[];
}

export interface ScienceTelemetryData {
  drug: {
    name: string;
    chemblId: string;
    pubchemCid: number;
    maxPhase: number;
    formula: string;
    molecularWeight: number;
    exactMass: string;
    xLogP: number;
    tpsa: number;
    hbd: number;
    hba: number;
    rotatableBonds: number;
    smiles: string;
    inChiKey: string;
    mechanism: string;
    comparators: {
      name: string;
      pubchemCid: number;
      note: string;
    }[];
  };
  bioactivity: {
    targetChemblId: string;
    targetName: string;
    humanAcheMedianIc50Nm: number | null;
    humanAcheIc50RangeNm: [number, number] | null;
    humanAcheKiNm: number | null;
    humanBcheMedianIc50Nm: number | null;
    selectivityFoldOverBche: number | null;
    assays: {
      type: string;
      valueNm: number;
      pchembl: string | null;
      description: string;
    }[];
  };
  genomics: {
    symbol: string;
    ensemblGeneId: string;
    description: string;
    assembly: string;
    locus: string;
    strand: number;
    maneSelectTranscript: string;
    proteinId: string;
    proteinLengthAa: number;
    exonCount: number;
    uniprotId: string;
    gtexDataset: string;
    gtexGencodeId: string;
    topTissues: {
      id: string;
      name: string;
      medianTpm: number;
      uberon: string;
    }[];
  };
  attributions: {
    name: string;
    url: string;
  }[];
}

export interface LiteraturePaper {
  id: string;
  pmid: string;
  doi: string | null;
  title: string;
  authors: string;
  journal: string;
  year: string;
  url: string;
  abstract: string;
  keyTakeaway: string;
  linkedRegions: string[];
  linkedResidues: string[];
}

export interface SceneLayersState {
  showLigand: boolean;
  showWaters: boolean;
  showInteractions: boolean;
  showGorgeSurface: boolean;
  showLabels: boolean;
  showBackbone: boolean;
}

export interface SceneSelection {
  kind: 'residue' | 'moiety' | 'water';
  id: string;
  title: string;
  badge: string;
  note: string;
}

export type ModelStatus = 'idle' | 'unsupported' | 'downloading' | 'ready' | 'generating' | 'error';

export type DocentMode = 'explore' | 'lab';

export interface GenerationStats {
  modelLabel: string;
  source: 'lfm' | 'instant';
  tokPerSec?: number;
  tokens?: number;
  latencyMs?: number;
}

export interface ToolCallEvent {
  name: string;
  args: Record<string, unknown>;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  tools?: ToolCallEvent[];
  pmids?: string[];
  sources?: LiteraturePaper[];
  stats?: GenerationStats;
  streaming?: boolean;
}
