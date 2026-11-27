import type { ResidueRange } from './af3';

export type FindingType =
  | 'analysis_quality'
  | 'interface_reproducibility'
  | 'local_global_disagreement'
  | 'prediction_outlier'
  | 'local_uncertainty'
  | 'confidence_geometry_conflict';

export type FindingStatus = 'supported' | 'mixed' | 'insufficient_data' | 'quality_warning';
export type EvidenceRole = 'supporting' | 'counter' | 'unknown';

export type FindingSubject = {
  label: string;
  chainIds: string[];
  predictionIds: string[];
  residueRanges: ResidueRange[];
};

export type FindingInspectAction =
  | { type: 'show_interface'; chainIds: [string, string] }
  | { type: 'show_residues'; residueRanges: ResidueRange[] }
  | { type: 'compare_prediction'; predictionId: string }
  | { type: 'open_pae'; chainIds: string[]; residueRanges: ResidueRange[] }
  | { type: 'show_models' }
  | { type: 'none' };

export type FindingEvidenceItem = {
  id: string;
  role: EvidenceRole;
  kind: string;
  label: string;
  displayValue: string;
  detail: string;
  predictionIds: string[];
  chainIds: string[];
  residueRanges: ResidueRange[];
  methodId: string;
  thresholdRefs: string[];
  availability: 'available' | 'unavailable' | 'not_applicable';
  inspectAction: FindingInspectAction;
};

export type FindingAssessability = {
  state: 'assessable' | 'partial' | 'blocked';
  evaluatedPredictionCount: number;
  totalPredictionCount: number;
  independentCoordinateSetCount: number;
  missingInputs: string[];
  exclusions: Array<{ predictionId: string; reason: string }>;
};

export type FindingPriority = {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  score: number;
  reason: string;
};

export type FindingProvenance = {
  engineVersion: string;
  ruleVersion: string;
  generatedAt: string;
  resultFingerprint: string;
  methodIds: string[];
  thresholdSetId: string;
  predictionIds: string[];
  wordingSource: 'deterministic_template' | 'ai_validated';
};

export type Finding = {
  presentation?: { interfaceContactState?: 'present' | 'absent' };
  id: string;
  type: FindingType;
  subject: FindingSubject;
  claim: string;
  summary: string;
  status: FindingStatus;
  assessability: FindingAssessability;
  supportingEvidence: FindingEvidenceItem[];
  counterEvidence: FindingEvidenceItem[];
  unknowns: FindingEvidenceItem[];
  inspectActions: FindingInspectAction[];
  priority: FindingPriority;
  provenance: FindingProvenance;
};

export type FindingRun = {
  id: string;
  resultFingerprint: string;
  engineVersion: string;
  ruleVersion: string;
  thresholdSetId: string;
  generatedAt: string;
  findings: Finding[];
  primaryFindingId: string | null;
  qualityNotices: string[];
  referencePredictionId: string;
};

export const FINDING_ENGINE_VERSION = 'finding-engine-v3';
export const FINDING_RULE_VERSION = 'finding-rules-v1';
export const FINDING_THRESHOLD_SET_ID = 'foldlens-heuristics-v1';
export const FINDING_SCHEMA_VERSION = 1 as const;
