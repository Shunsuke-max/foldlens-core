import type { ResidueRange } from './af3';

/** Selection is captured in the declared reference's polymer residue identities, not array offsets. */
export type AlignmentAnchor =
  | { kind: 'global' }
  | { kind: 'chain'; chainId: string }
  | { kind: 'selection'; predictionId: string; residueKeys: string[] };

export type PairwiseRmsdEntry = {
  predictionAId: string;
  predictionBId: string;
  anchorRmsd: number | null;
  globalRmsd: number | null;
  interfaceRmsd: number | null;
  matchedResidues: number;
  anchorResidues: number;
  reason: string;
};

export type ResidueVariability = {
  key: string;
  chainId: string;
  residueId: string;
  residueNumber: number;
  variability: number | null;
  modelCount: number;
};

export type ContactPersistence = {
  chainA: string;
  residueA: string;
  chainB: string;
  residueB: string;
  observedCount: number;
  assessableModelCount: number;
  fraction: number;
};

/** Local inspection detail; intentionally omitted from bounded AI facts. */
export type ContactModelObservation = {
  predictionId: string;
  state: 'present' | 'absent' | 'unassessable';
  reason: string;
  /** Optional for older saved sessions; exact pair details computed on demand. */
  detail?: {
    distance: number | null;
    mappedResidues: [string, string] | null;
    /** AF3 matrix[aligned token][scored token], in Å. */
    paeBOnA: number | null;
    paeAOnB: number | null;
    plddtA: number | null;
    plddtB: number | null;
    confidenceReason: string;
  };
};
export type InspectableContact = ContactPersistence & { models: ContactModelObservation[] };

/** Only derived, bounded facts. No coordinates, CIF, sequences, or raw contact signatures. */
export type EnsembleAnalysisFacts = {
  referencePredictionId: string;
  alignmentAnchor: { kind: AlignmentAnchor['kind']; chainId?: string; residueCount?: number };
  predictionCount: number;
  assessablePredictionCount: number;
  distinctCoordinatePredictionCount: number;
  medianAnchorRmsd: number | null;
  medianGlobalRmsd: number | null;
  medianInterfaceRmsd: number | null;
  medianContactJaccard: number | null;
  highVariabilityRegions: Array<ResidueRange & { meanVariability: number; minModelCount: number }>;
  strongestContactPersistence: ContactPersistence[];
  lowestRecurrentContactPersistence: ContactPersistence[];
  contactDefinition: 'Polymer ATOM heavy-atom contact ≤ 5 Å; primary alternate conformer';
  interpretation: 'Prediction agreement is not molecular dynamics or experimental validation; duplicate coordinates do not establish independent evidence.';
};
