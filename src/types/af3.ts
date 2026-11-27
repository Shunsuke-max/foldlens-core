import type { AlignmentAnchor } from './ensemble';
import type { AgentDecisionRecord } from './analysis';
import type { FindingRun } from './findings';
import type { MeasurementState, RepresentationState, SelectionSet, StructureClickGranularity } from './structure';

export type ChainInfo = {
  id: string;
  label: string;
  kind: 'protein' | 'nucleic' | 'ligand' | 'unknown';
  color: string;
  range?: string;
  /** CCD/residue identifiers used to select this ligand in structure coordinates. */
  ligandCodes?: string[];
  /** Coordinate-chain identifiers, which can differ from the logical AF3 entity id. */
  sourceChainIds?: string[];
  /** Physical label-chain IDs (author fallback), bound separately for each model. */
  modelChainIds?: Record<string, string[]>;
  /** Number of equivalent ligand instances represented by this entry. */
  instanceCount?: number;
};

export type AF3Summary = {
  ptm?: number;
  iptm?: number;
  rankingScore?: number;
  hasClash?: boolean;
  fractionDisordered?: number;
  chainIds?: string[];
  chainPtm?: number[];
  chainIptm?: number[];
  chainPairIptm?: number[][];
  chainPairPaeMin?: number[][];
};

export type AF3Confidence = {
  sources?: { plddt?: string; pae?: string; contactProbs?: string; atomPlddts?: string };
  pae?: number[][];
  tokenChainIds?: string[];
  tokenResidueIds?: number[];
  tokenResidues?: TokenResidue[];
  tokenPlddts?: number[];
  atomPlddts?: number[];
  atomChainIds?: string[];
  contactProbs?: number[][];
};

export type TokenResidue = {
  sequenceNamespace?: 'label' | 'auth';
  chainNamespace?: 'label' | 'auth';
  tokenIndex: number;
  chainId: string;
  residueId: string;
  residueNumber?: number;
  residueName?: string;
  isHetero?: boolean;
};

export type Prediction = {
  sourceFiles?: { structure: string; summary?: string; confidence?: string; ranking?: string };
  /** Local input metadata; never included in the agent dataset. */
  proteinMetadata?: import('../lib/proteinNameMetadata').ProteinMetadataMap;
  id: string;
  label: string;
  path: string;
  cif: string;
  seed?: string;
  sample?: number;
  summary: AF3Summary;
  confidence?: AF3Confidence;
};

export type AF3Result = {
  /** Original auxiliary files remain local and travel with session backups. */
  artifacts?: AF3Artifact[];
  jobName: string;
  sourceName: string;
  predictions: Prediction[];
  chains: ChainInfo[];
  domainAnnotations?: DomainAnnotation[];
  biologicalContext?: BiologicalContext;
  notices: string[];
  isDemo?: boolean;
};

export type AF3Artifact = {
  path: string;
  kind: 'structure' | 'summary' | 'confidence' | 'input' | 'ranking' | 'msa' | 'template' | 'distogram' | 'embeddings' | 'terms' | 'other';
  bytes: number;
  status: 'used' | 'retained' | 'unavailable';
  note: string;
  /** Structure text already lives in Prediction.cif; avoid duplicating it here. */
  content?: string;
  encoding?: 'utf8' | 'base64';
};

export type BiologicalContext = {
  displayName: string;
  organism?: string;
  summary: { en: string; ja: string };
  relevance?: { en: string; ja: string };
  sourceLabel: string;
};

export type Selection = {
  /** Exact axis membership when a selection is non-contiguous. Bounds are display-only. */
  xIndices?: number[];
  yIndices?: number[];
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
} | null;

export type FocusMode = 'all' | 'interface' | 'pocket' | 'domains';

export type DomainAnnotation = ResidueRange & {
  id: string;
  label: string;
  source: 'interpro' | 'provided';
};

export type DomainRegion = Omit<DomainAnnotation, 'source'> & {
  source: DomainAnnotation['source'] | 'pae';
  color: string;
  meanPlddt: number | null;
  meanInternalPae: number | null;
  closestDomainId: string | null;
  closestDomainLabel: string | null;
  closestDomainPae: number | null;
};

export type ResearchReview = { status: 'unreviewed' | 'reviewed' | 'deferred'; note: string };

/** 3Dmol translation, zoom and normalized rotation quaternion in the reference frame. */
export type CameraView = [number, number, number, number, number, number, number, number];
export type ViewEvidence = {
  label: string;
  residueKeys: string[];
  methodVersion: string;
  contactDefinition: string;
  analyzedPredictionIds: string[];
  contacts: import('./ensemble').InspectableContact[];
  residues: import('./ensemble').ResidueVariability[];
};
export type SavedView = {
  id: string;
  name: string;
  note: string;
  createdAt: string;
  view: Omit<FoldLensViewState, 'savedViews' | 'researchReviews' | 'proteinNames'>;
  evidence: ViewEvidence;
};

export type FoldLensViewState = {
  camera?: { predictionId: string; view: CameraView };
  savedViews?: SavedView[];
  proteinNames?: import('../lib/proteinNames').ProteinNames;
  researchReviews?: Record<string, ResearchReview>;
  selectedId: string;
  compareId?: string;
  /** Visible overlays, excluding selectedId. Missing on legacy single-comparison sessions. */
  overlayIds?: string[];
  visibleChains: string[];
  colorMode: 'confidence' | 'chains' | 'variability';
  alignmentAnchor?: AlignmentAnchor;
  ensembleInterface?: [string, string];
  brightness?: number;
  surface: boolean;
  surfaceOnly?: boolean;
  focusMode?: FocusMode;
  contactPairStyle?: ContactPairStyle;
  selectedDomainId?: string;
  mobileTab?: 'structure' | 'pae' | 'models' | 'insights';
  inspectorTab?: 'analysis' | 'ask';
  findingDepth?: 'brief' | 'inspect' | 'models' | 'detailed';
  selectedFindingId?: string;
  selection: Selection;
  structureSelection?: SelectionSet | null;
  structureClickGranularity?: StructureClickGranularity;
  measurement?: MeasurementState;
  representation?: RepresentationState;
};

export type FoldLensSession = {
  format: 'foldlens-session';
  version: 1 | 2 | 3;
  schemaVersions?: {
    selection: 1;
    structureIndex: 1;
    contactDefinition: 1;
    finding?: 1;
  };
  savedAt: string;
  result: AF3Result;
  view: FoldLensViewState;
  agentTurns?: AgentDecisionRecord[];
  findingRun?: FindingRun;
};

export type ResidueRange = {
  chainId: string;
  start: number;
  end: number;
};

export type ContactPairStyle = 'stick' | 'sphere' | 'surface';
