import type { EnsembleAnalysisFacts } from './ensemble';
import type { BiologicalContext, DomainRegion, ResidueRange, Selection } from './af3';
export type UsageMetadata = Record<string, unknown>;
import type { SelectionSet } from './structure';
import type { ContactEvidence } from '../lib/contactEvidence';

export type InterfaceFact = {
  chainA: string;
  chainB: string;
  iptm: number | null;
  paeMin: number | null;
  paeMedian: number | null;
  paeMean: number | null;
  paeForwardMean: number | null;
  paeReverseMean: number | null;
  lowPaeFraction: number | null;
};

export type LowConfidenceRegion = ResidueRange & {
  meanPlddt: number;
};

export type SelectionFact = {
  source?: string;
  label: string;
  meanPae: number | null;
  medianPae: number | null;
  forwardMeanPae: number | null;
  reverseMeanPae: number | null;
  lowPaeFraction: number | null;
  alignedLabel: string;
  scoredLabel: string;
  residueRanges: ResidueRange[];
  matrixRange: NonNullable<Selection>;
};

export type DomainFact = Omit<DomainRegion, 'color'>;

export type StructureSelectionFact = {
  label: string;
  targetCount: number;
  selection?: SelectionSet;
  atomCount?: number;
  residueCount?: number;
  mappedResidueCount?: number;
  tokenCount?: number;
  plddt?: { mean: number; min: number; max: number; count: number } | null;
  plddtSource?: string;
  source?: string;
};

/** Frozen at submission; evidence must never silently follow a later selection. */
export type AssistantSelectionContext = Pick<AnalysisFacts, 'selection' | 'structureSelection'>;

export type StructureMeasurementFact = {
  endpointA: string;
  endpointB: string;
  kind: 'atomDistance' | 'minimumDistance';
  distance: number;
  atomsA: number;
  atomsB: number;
  contactCount: number;
  cutoff: number;
  atomMode: 'heavy' | 'all';
};

export type ComparisonAlignmentFact = {
  comparisonLabel: string;
  rmsd: number;
  matchedAtoms: number;
  chainMappings: string[];
};

export type AnalysisFacts = {
  jobName: string;
  predictionId?: string;
  predictionLabel: string;
  rankingScore: number | null;
  ptm: number | null;
  iptm: number | null;
  hasClash: boolean | null;
  hasPae: boolean;
  hasPlddt: boolean;
  chainRanges: ResidueRange[];
  primaryInterface: InterfaceFact | null;
  domains: DomainFact[];
  lowConfidenceRegions: LowConfidenceRegion[];
  selection: SelectionFact | null;
  structureSelection?: StructureSelectionFact | null;
  structureMeasurement?: StructureMeasurementFact | null;
  comparisonAlignment?: ComparisonAlignmentFact | null;
  biologicalContext: BiologicalContext | null;
  notices: string[];
};

export type EvidenceAction = {
  type: 'show_interface' | 'show_residues' | 'show_selection' | 'show_structure_selection' | 'none';
  structureSelection?: SelectionSet;
  chainIds: string[];
  residueRanges: ResidueRange[];
  selection: Selection;
};

export type AssistantEvidence = {
  id: string;
  label: string;
  value: string;
  interpretation: string;
  action: EvidenceAction;
  source?: string;
};

export type AssistantResponse = {
  kind: 'confidence_analysis' | 'biological_background';
  answer: string;
  evidence: AssistantEvidence[];
  alternative: string;
  falsification: string;
  nextQuestions: string[];
  caveats: string[];
};

export type AssistantIntent =
  | 'overall_assessment'
  | 'interface_reliability'
  | 'selection_support'
  | 'regional_uncertainty'
  | 'structural_region_priority'
  | 'clash_review'
  | 'biological_context'
  | 'scope_boundary'
  | 'alternative_interpretation'
  | 'falsification'
  | 'comparison';

export type EvidenceRef =
  | 'input_conditions'
  | `interface_joint:${number}:${number}`
  | 'dataset_coverage'
  | 'primary_interface_iptm'
  | 'primary_interface_pae'
  | 'primary_interface_contacts'
  | 'primary_interface_consensus'
  | 'ensemble_metric_comparison'
  | 'ensemble_structural_analysis'
  | 'ensemble_contact_persistence'
  | 'lowest_confidence_region'
  | 'active_selection_pae'
  | 'top_structural_region_plddt'
  | 'top_structural_region_pae'
  | 'ranking_score'
  | 'overall_ptm'
  | 'overall_iptm'
  | 'clash_status'
  | 'active_structure_selection'
  | 'active_selection_plddt'
  | 'active_structure_measurement'
  | 'comparison_alignment';

export type AssistantPlan = {
  intent: AssistantIntent;
  evidenceRefs: EvidenceRef[];
  language: 'en' | 'ja';
  followUpIntents: AssistantIntent[];
  backgroundAnswer: string | null;
};

export type AssistantDraft = {
  intent: AssistantIntent;
  evidenceRefs: EvidenceRef[];
  language: 'en' | 'ja';
  answer: string;
  alternative: string;
  falsification: string;
  nextQuestions: string[];
  caveats: string[];
};

export type AssistantHistoryItem = {
  role: 'user' | 'assistant';
  content: string;
};

/** Exact excerpts of saved turns, not new observations or verified conclusions. */
export type AssistantDiscussionContext = {
  version: 1;
  totalTurns: number;
  userStatements: Array<{
    turnId: number;
    kind: 'goal' | 'hypothesis' | 'correction';
    text: string;
    predictionId: string;
    selection: string | null;
    ensembleKey: string | null;
  }>;
  earlierExchanges: Array<{
    turnId: number;
    question: string;
    conclusion: string;
    alternative: string;
    proposedCheck: string;
    predictionId: string;
    selection: string | null;
    ensembleKey: string | null;
    source: 'live' | 'local';
  }>;
};

export type AgentInterfaceFact = InterfaceFact & {
  contactEvidence?: ContactEvidence;
  contactCount: number | null;
  contactingResidueCountA: number | null;
  contactingResidueCountB: number | null;
  contactResidueRanges: ResidueRange[];
};

export type AgentPredictionFacts = {
  summaryDetails?: { source: string | null; fractionDisordered: number | null; omittedChainCount: number; chains: Array<{ chainId: string; ptm: number | null; iptm: number | null }> };
  predictionId: string;
  label: string;
  seed: string | null;
  sample: number | null;
  rankingScore: number | null;
  ptm: number | null;
  iptm: number | null;
  hasClash: boolean | null;
  hasPae: boolean;
  hasPlddt: boolean;
  lowConfidenceRegions: LowConfidenceRegion[];
  domains: DomainFact[];
  selection: SelectionFact | null;
  interfaces: AgentInterfaceFact[];
};

export type ConsensusInterfaceFact = {
  chainA: string;
  chainB: string;
  predictionCount: number;
  confidenceEvaluatedCount: number;
  confidenceSupportedCount: number;
  contactComparableCount: number;
  similarContactCount: number | null;
  medianContactJaccard: number | null;
  medianIptm: number | null;
  medianPae: number | null;
  reproducibilityAssessable: boolean;
  activeContactRanges: ResidueRange[];
};

export type AgentAnalysisDataset = {
  inputConditions?: import('../lib/af3InputEvidence').InputConditions;
  fileCoverage?: { total: number; used: number; retained: number; unavailable: number; kinds: Array<{ kind: string; count: number }> };
  ensemble?: EnsembleAnalysisFacts;
  coverage?: {
    totalPredictionCount: number;
    omittedPredictionIds: string[];
    totalInterfaceCount: number;
    evaluatedInterfaceCount: number;
    selectionPolicy: string;
    coordinateIdentity: string;
    contactScope: string;
  };
  jobName: string;
  activePredictionId: string;
  predictionCount: number;
  independentCoordinateSetCount: number;
  predictions: AgentPredictionFacts[];
  consensusInterfaces: ConsensusInterfaceFact[];
};

export type AgentToolName =
  | 'inspect_input_conditions'
  | 'inspect_data_coverage'
  | 'inspect_contact_evidence'
  | 'inspect_overall_confidence'
  | 'inspect_interface'
  | 'find_uncertain_regions'
  | 'inspect_selected_region'
  | 'compare_predictions'
  | 'compare_interface_consistency';

export type AgentProfileId = 'foldlens_researcher' | 'interface_investigator';

export type AgentTraceStep = {
  id: string;
  tool: AgentToolName;
  title: string;
  observation: string;
  evidenceRefs: EvidenceRef[];
};

export type AgentRunSummary = {
  mode: 'tool_loop' | 'deterministic_fallback';
  steps: AgentTraceStep[];
  stopReason: 'answer_complete' | 'step_limit' | 'local_fallback';
};

export type AgentDecisionRecord = {
  /** Original cloud UUID, retained while an interrupted request can be recovered. */
  recoveryRequestId?: string;
  requestPending?: boolean;
  selectionContext?: AssistantSelectionContext;
  ensembleContext?: { key: string; label: string };
  id: number;
  question: string;
  response: AssistantResponse;
  source: 'live' | 'local';
  model: string;
  notice?: string;
  agentProfile?: AgentProfileId;
  agentRun?: AgentRunSummary;
  predictionId: string;
  predictionLabel: string;
  createdAt: string;
};

export type AssistantEnvelope = {
  research?: import('../lib/research/schema').Proposal;
  schemaVersion?: 3 | 4;
  requestId?: string;
  data: AssistantResponse;
  source: 'live' | 'local';
  model: string;
  fallbackReason: string | null;
  agentProfile?: AgentProfileId;
  agentRun?: AgentRunSummary;
  usage?: UsageMetadata;
};
