export type Vec3 = [number, number, number];

export type ResidueRole = 'pas' | 'gorge' | 'acyl' | 'cas' | 'oxyanion' | 'triad';

export type MoietyId = 'indanone' | 'piperidine' | 'benzyl';

export type InteractionType =
  | 'hbond'
  | 'water_bridge'
  | 'pi_stack'
  | 'cation_pi'
  | 'triad_relay'
  | 'triad_perturbed'
  | 'steric_wall';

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
  formalCharge?: number;
  chirality?: 'R' | 'S';
}

export type BondTuple = [number, number, number]; // [atomA, atomB, bondOrder (1 | 1.5 | 2)]

export interface ResidueRecord {
  id: string;
  resi: number;
  uniprotResi: number;
  resn: string;
  label: string;
  role: ResidueRole;
  note: string;
  center: Vec3;
  ca: Vec3;
  atoms: AtomRecord[];
  bonds: BondTuple[];
}

export interface DisulfideRecord {
  id: string;
  parentChain: 'A' | 'B';
  resA: string;
  resB: string;
  p1: Vec3;
  p2: Vec3;
  distance: number;
}

export interface GlycanRecord {
  id: string;
  name: string;
  chain: string;
  parentChain: 'A' | 'B';
  attachedResidue: string;
  pos: Vec3;
  atomCount: number;
  atoms: AtomRecord[];
  bonds: BondTuple[];
}

export interface GlycanLinkRecord {
  id: string;
  parentChain: 'A' | 'B';
  kind: 'asn' | 'glycosidic';
  from: string;
  to: string;
  p1: Vec3;
  p2: Vec3;
  distance: number;
}

export interface MissingLoopRecord {
  chain: 'A' | 'B';
  kind?: 'internal' | 'terminal';
  startResn: string;
  startResi: number;
  endResn: string;
  endResi: number;
  missingCount: number;
}

export interface InterResidueBondRecord {
  fromResi: number;
  toResi: number;
  fromAtom: string;
  toAtom: string;
  p1: Vec3;
  p2: Vec3;
  order: 1;
}

export interface MoietyInfo {
  id: MoietyId;
  name: string;
  targetSite: string;
  description: string;
}

export interface LigandRecord {
  id: string;
  name: string;
  enantiomer: string;
  protonationNote: string;
  atoms: AtomRecord[];
  bonds: BondTuple[];
  moieties: MoietyInfo[];
}

export interface WaterRecord {
  id: string;
  resi: number;
  chain: 'A' | 'B';
  pos: Vec3;
  shell: 1 | 2;
  occupancy?: number;
  bFactor?: number;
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
  planeDistance?: number;
  tiltDeg?: number;
  lateralOffset?: number;
  angleDeg?: number;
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
  highlightMoieties: MoietyId[];
  interactionTypes: InteractionType[];
}

export interface AcheStructureData {
  metadata: {
    pdbId: string;
    title: string;
    method: string;
    resolutionAngstrom: number;
    chain: string;
    constructNote?: string;
    watersNote?: string;
    dimerInterfaceNote?: string;
    meanProteinBFactor?: number;
    altLocSelectedCountChainA?: number;
    ligandId: string;
    ligandName: string;
    enantiomer: string;
    chiralityVerified?: boolean;
    backboneCount: number;
    dimerBackboneCount: number;
    originOffset: Vec3;
    numberingOffset: number;
    numberingNote: string;
    missingLoops?: MissingLoopRecord[];
    ncsCheck?: {
      chainA_ser203_his447: number;
      chainB_ser203_his447: number;
      chainA_phe295_o24: number;
      chainB_phe295_o24: number;
    };
    rcsbUrl: string;
  };
  backbone: BackbonePoint[];
  dimerBackbone: BackbonePoint[];
  disulfides: DisulfideRecord[];
  glycans: GlycanRecord[];
  glycanLinks?: GlycanLinkRecord[];
  residues: ResidueRecord[];
  interResidueBonds?: InterResidueBondRecord[];
  ligand: LigandRecord;
  waters: WaterRecord[];
  interactions: InteractionRecord[];
  gorgeAxis: Vec3[];
  regions: GorgeRegion[];
}

export interface ComparatorDrug {
  name: string;
  chemblId: string;
  pubchemCid: number;
  humanAcheMedianIc50Nm: number | null;
  humanAcheIqrNm?: [number, number] | null;
  humanAcheSampleCount: number;
  humanBcheMedianIc50Nm: number | null;
  humanBcheIqrNm?: [number, number] | null;
  humanBcheSampleCount: number;
  selectivityFoldOverBche: number | null;
  isCovalentTimeDependent?: boolean;
  covalentKineticsNote?: string;
  mechanismClass: string;
  note: string;
}

export interface ScienceTelemetryData {
  drug: {
    name: string;
    enantiomer: string;
    clinicalForm: string;
    chemblId: string;
    pubchemCid: number;
    pubchemCidR?: number;
    maxPhase: number;
    formula: string;
    molecularWeight: number;
    exactMass: number;
    xLogP: number;
    tpsa: number;
    hbd: number;
    hba: number;
    rotatableBonds: number;
    pKa: number;
    pKaSourceNote?: string;
    logD74Approx?: string;
    hbdPh74?: number;
    protonationAtPh74: string;
    protonationPercentPh7425C?: number;
    lipinskiRo5Pass: boolean;
    bbbNote: string;
    cnsMpoNote?: string;
    pkNote?: string;
    peripheralSideEffects: string;
    halfLifeHours: number;
    symptomaticDisclaimer: string;
    smiles: string;
    isomericSmilesR: string;
    inChiKey: string;
    inChiKeyR?: string;
    mechanism: string;
    comparators: ComparatorDrug[];
    inhibitorClasses: {
      name: string;
      example: string;
      mechanism: string;
    }[];
  };
  bioactivity: {
    chemblVersion?: string;
    targetChemblId: string;
    targetOrganism: string;
    targetName: string;
    bcheTargetChemblId: string;
    humanAcheMedianIc50Nm: number | null;
    humanAcheIqrNm?: [number, number] | null;
    humanAcheIc50RangeNm: [number, number] | null;
    humanAcheKiNm: number | null;
    humanAcheKiCount?: number;
    humanBcheMedianIc50Nm: number | null;
    humanBcheIqrNm?: [number, number] | null;
    humanBcheIc50RangeNm?: [number, number] | null;
    selectivityFoldOverBche: number | null;
    sampleCountAche: number;
    rawCountAche?: number;
    sampleCountBche: number;
    rawCountBche?: number;
    dedupNote?: string;
    bcheSelectivityBasis: string;
    covalentCaveat?: string;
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
    ensemblVersion?: string;
    description: string;
    assembly: string;
    locus: string;
    strand: number;
    canonicalTranscript: string;
    transcriptNote?: string;
    proteinId: string;
    proteinLengthAa: number;
    exonCount: number;
    exonCountNote?: string;
    uniprotId: string;
    numberingNote: string;
    isoforms: {
      name: string;
      location: string;
      role: string;
    }[];
    gtexDataset: string;
    gtexGencodeId: string;
    gtexCaveat?: string;
    topTissues: {
      id: string;
      name: string;
      medianTpm: number;
      uberon: string;
      note?: string;
    }[];
  };
  attributions: {
    name: string;
    license?: string;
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
  species?: string;
  studyType?: string;
  summary: string;
  keywords?: string[];
  keyTakeaway: string;
  linkedRegions: string[];
  linkedResidues: string[];
}

export interface ProvenanceManifest {
  builtUtc: string;
  fetchedUtc?: string;
  versions: {
    pdbId: string;
    chembl?: string;
    ensembl?: string;
    gtex?: string;
    uniprot?: string;
  };
  fallbacks?: string[];
  rawArtifacts: {
    file: string;
    url: string;
    bytes: number;
    sha256: string;
    note?: string;
  }[];
}

export interface SceneLayersState {
  showLigand: boolean;
  showWaters: boolean;
  showInteractions: boolean;
  showGorgeSurface: boolean;
  showLabels: boolean;
  showBackbone: boolean;
  showDimer: boolean;
  showPtms: boolean;
  cpkColors: boolean;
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
  mode?: DocentMode;
  thinking?: string;
  tools?: ToolCallEvent[];
  pmids?: string[];
  sources?: LiteraturePaper[];
  retrievedSources?: LiteraturePaper[];
  stats?: GenerationStats;
  streaming?: boolean;
}
