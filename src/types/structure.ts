export const SELECTION_SCHEMA_VERSION = 1 as const;
export const STRUCTURE_INDEX_SCHEMA_VERSION = 1 as const;
export const CONTACT_DEFINITION_SCHEMA_VERSION = 1 as const;
export const MEASUREMENT_SCHEMA_VERSION = 1 as const;
export const COMPARISON_SCHEMA_VERSION = 1 as const;
// Local structures and exact selections can exceed the AI request's byte budget.
export const MAX_STRUCTURE_TOKENS = 100_000;
export const MAX_STRUCTURE_CHAINS = 256;
export const MAX_CONFIDENCE_MATRIX_TOKENS = 8192;
export const MAX_SELECTION_TARGETS = 100_000;
export const MAX_STRUCTURE_KEY_LENGTH = 4096;

export type ChainRecord = {
  chainKey: string;
  predictionId: string;
  entityId?: string;
  labelAsymId?: string;
  authAsymId?: string;
  displayId: string;
  viewerChainId: string;
  logicalChainIds: string[];
};

export type ResidueRecord = {
  /** Per-residue display/logical IDs; a neighboring row may use another fallback. */
  displayChainId?: string;
  logicalChainIds?: string[];
  residueKey: string;
  predictionId: string;
  chainKey: string;
  labelSeqId?: string;
  authSeqId?: string;
  insertionCode?: string;
  residueName: string;
  displayResidueId: string;
  isHetero: boolean;
  /** Entity membership is independent of the raw ATOM/HETATM record flag. */
  isPolymer?: boolean;
  order: number;
};

export type AtomCoordinateIdentity = {
  labelAsymId?: string;
  authAsymId?: string;
  labelSeqId?: string;
  authSeqId?: string;
  insertionCode?: string;
};

export type AtomRecord = {
  /** Original row IDs, including missing values; never inherit a neighbor's IDs. */
  coordinateIdentity?: AtomCoordinateIdentity;
  atomKey: string;
  predictionId: string;
  residueKey: string;
  atomName: string;
  element: string;
  altLoc?: string;
  serial?: string;
  viewerSerial?: number;
  x: number;
  y: number;
  z: number;
};

export type StructureIndex = {
  /** Coordinate numbering chosen with the full logical chain set, independent of confidence numbering. */
  coordinateNamespace?: 'label' | 'auth';
  schemaVersion: typeof STRUCTURE_INDEX_SCHEMA_VERSION;
  predictionId: string;
  chains: ReadonlyMap<string, ChainRecord>;
  residues: ReadonlyMap<string, ResidueRecord>;
  atoms: ReadonlyMap<string, AtomRecord>;
  chainAliases: ReadonlyMap<string, string[]>;
  chainResidues: ReadonlyMap<string, string[]>;
  /** Declared logical IDs map to exact residues, even when a physical chain is split. */
  logicalChainResidues?: ReadonlyMap<string, string[]>;
  residueAtoms: ReadonlyMap<string, string[]>;
  residueToTokens: ReadonlyMap<string, number[]>;
  tokenToResidues: ReadonlyMap<number, string[]>;
  tokenResidues?: ReadonlyArray<import('./af3').TokenResidue>;
  viewerAtomLookup: ReadonlyMap<string, string[]>;
};

type TargetBase = {
  predictionId: string;
};

export type ChainSelectionTarget = TargetBase & {
  kind: 'chain';
  chainKey: string;
};

export type ResidueSelectionTarget = TargetBase & {
  kind: 'residue';
  residueKey: string;
};

export type ResidueRangeSelectionTarget = TargetBase & {
  kind: 'residueRange';
  chainKey: string;
  startResidueKey: string;
  endResidueKey: string;
};

export type LigandInstanceSelectionTarget = TargetBase & {
  kind: 'ligandInstance';
  residueKey: string;
};

export type AtomSelectionTarget = TargetBase & {
  kind: 'atom';
  atomKey: string;
};

export type SelectionTarget =
  | ChainSelectionTarget
  | ResidueSelectionTarget
  | ResidueRangeSelectionTarget
  | LigandInstanceSelectionTarget
  | AtomSelectionTarget;

export type SelectionSet = {
  schemaVersion: typeof SELECTION_SCHEMA_VERSION;
  id: string;
  name?: string;
  targets: SelectionTarget[];
};

export type Representation =
  | { type: 'cartoon' }
  | { type: 'stick'; radius?: number }
  | { type: 'sphere'; scale?: number }
  | { type: 'surface'; opacity?: number };

export type DisplayLayer = {
  id: string;
  selectionId: string;
  representations: Representation[];
  order: number;
  visible: boolean;
  colorMode: 'chain' | 'confidence' | 'element' | 'residue' | 'custom';
  customColor?: string;
  opacity?: number;
  role: 'base' | 'user' | 'selection' | 'hover' | 'measurement';
};

export type RepresentationState = {
  selections: SelectionSet[];
  layers: DisplayLayer[];
};

export type RepresentationLayerDraft = Pick<DisplayLayer, 'representations' | 'colorMode' | 'customColor' | 'opacity'>;

export type ContactDefinition = {
  schemaVersion: typeof CONTACT_DEFINITION_SCHEMA_VERSION;
  cutoff: number;
  atomMode: 'heavy' | 'all';
  includeWater: boolean;
  includeLigands: boolean;
  altLocPolicy: 'primary' | 'all';
};

export const DEFAULT_CONTACT_DEFINITION: ContactDefinition = {
  schemaVersion: CONTACT_DEFINITION_SCHEMA_VERSION,
  cutoff: 4.5,
  atomMode: 'heavy',
  includeWater: false,
  includeLigands: true,
  altLocPolicy: 'primary',
};

export type MeasurementEndpoint = {
  selection: SelectionSet;
};

export type MeasurementState = {
  schemaVersion: typeof MEASUREMENT_SCHEMA_VERSION;
  endpointA?: MeasurementEndpoint;
  endpointB?: MeasurementEndpoint;
  definition: ContactDefinition;
};

export type ContactResiduePair = {
  residueAKey: string;
  residueBKey: string;
  atomAKey: string;
  atomBKey: string;
  distance: number;
};

export type MeasurementResult = {
  kind: 'atomDistance' | 'minimumDistance';
  distance: number;
  atomAKey: string;
  atomBKey: string;
  atomsA: number;
  atomsB: number;
  contactPairs: ContactResiduePair[];
  definition: ContactDefinition;
};

export type RigidTransform = {
  /** Row-major 3 × 3 rotation mapping comparison coordinates into the primary frame. */
  rotation: [number, number, number, number, number, number, number, number, number];
  translation: [number, number, number];
};

export type ComparisonChainMapping = {
  primaryChainKey: string;
  comparisonChainKey: string;
  primaryChainId: string;
  comparisonChainId: string;
  matchedAtoms: number;
};

export type ComparisonAlignment = {
  schemaVersion: typeof COMPARISON_SCHEMA_VERSION;
  transform: RigidTransform;
  rmsd: number;
  matchedAtoms: number;
  chainMappings: ComparisonChainMapping[];
};

export type ViewerClickedAtom = {
  chain?: string;
  resi?: number | string;
  icode?: string;
  resn?: string;
  atom?: string;
  serial?: number | string;
  index?: number;
};

export type StructureClickGranularity = 'residue' | 'atom';

export type ViewerAtomSelection = Record<string, unknown>;
