import { resultFingerprint } from './resultIdentity';
import type { AF3Result, ResidueRange } from '../types/af3';
import type { AgentAnalysisDataset, ConsensusInterfaceFact } from '../types/analysis';
import {
  FINDING_ENGINE_VERSION,
  FINDING_RULE_VERSION,
  FINDING_THRESHOLD_SET_ID,
  type Finding,
  type FindingAssessability,
  type FindingEvidenceItem,
  type FindingInspectAction,
  type FindingPriority,
  type FindingRun,
  type FindingStatus,
  type FindingSubject,
  type FindingType,
} from '../types/findings';
import type { StructuralEnsembleComparison } from './structureComparison';
import type { UncertainRegion } from './uncertainty';

export const FINDING_THRESHOLDS = {
  contactCutoffAngstrom: 5,
  contactJaccard: 0.5,
  interfaceRmsdAngstrom: 3,
  globalRmsdAngstrom: 2.5,
  interfacePaeAngstrom: 10,
  interfaceIptm: 0.6,
  interfaceConsensusFraction: 0.8,
} as const;

export type FindingThresholdDefinition = {
  id: string;
  value: number;
  unit: 'angstrom' | 'fraction' | 'ratio';
  scope: string;
  rationale: string;
  ruleVersion: string;
  treatment: 'decision_rule' | 'context_only';
};

/** Direction of the existing rule, shared by the UI and exported reports. */
export function formatFindingThreshold(item: FindingThresholdDefinition, locale: 'en' | 'ja') {
  const operator = item.id === 'dominant-cluster-majority-v1' ? '>'
    : ['interface-consensus-fraction-v1', 'contact-jaccard-v1', 'interface-iptm-context-v1'].includes(item.id) ? '≥' : '≤';
  const value = item.unit === 'angstrom' ? `${item.value} Å` : item.id === 'interface-iptm-context-v1' ? String(item.value) : `${item.value * 100}%`;
  return locale === 'ja' ? value + ({ '>': '超', '≥': '以上', '≤': '以下' }[operator]) : `${operator} ${value}`;
}

export const FINDING_THRESHOLD_DEFINITIONS: readonly FindingThresholdDefinition[] = [
  { id: 'interface-consensus-fraction-v1', value: FINDING_THRESHOLDS.interfaceConsensusFraction, unit: 'fraction', scope: 'Fraction of comparable models reproducing the interface', rationale: 'Initial consensus coverage rule; valid zero-contact models remain in the denominator.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
  { id: 'contact-cutoff-5a', value: FINDING_THRESHOLDS.contactCutoffAngstrom, unit: 'angstrom', scope: 'Heavy-atom interface contact definition', rationale: 'Initial FoldLens contact-map definition; disclose and calibrate with the validation corpus.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
  { id: 'contact-jaccard-v1', value: FINDING_THRESHOLDS.contactJaccard, unit: 'fraction', scope: 'Cross-prediction interface contact overlap', rationale: 'Initial reproducibility heuristic requiring at least half of contact pairs to overlap.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
  { id: 'interface-rmsd-v1', value: FINDING_THRESHOLDS.interfaceRmsdAngstrom, unit: 'angstrom', scope: 'Interface RMSD after declared alignment', rationale: 'Initial local-geometry agreement heuristic; requires representative-corpus calibration.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
  { id: 'global-rmsd-v1', value: FINDING_THRESHOLDS.globalRmsdAngstrom, unit: 'angstrom', scope: 'Whole-complex backbone RMSD', rationale: 'Initial global-arrangement agreement heuristic; requires representative-corpus calibration.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
  { id: 'interface-pae-context-v1', value: FINDING_THRESHOLDS.interfacePaeAngstrom, unit: 'angstrom', scope: 'Reciprocal interface PAE context', rationale: 'Confidence context only; never establishes binding or experimental validity.', ruleVersion: FINDING_RULE_VERSION, treatment: 'context_only' },
  { id: 'interface-iptm-context-v1', value: FINDING_THRESHOLDS.interfaceIptm, unit: 'fraction', scope: 'AF3 interface confidence context', rationale: 'Confidence context only; interpreted separately from cross-model geometry.', ruleVersion: FINDING_RULE_VERSION, treatment: 'context_only' },
  { id: 'dominant-cluster-majority-v1', value: 0.5, unit: 'ratio', scope: 'Largest deterministic structural group', rationale: 'A dominant arrangement must contain strictly more than half of supplied predictions.', ruleVersion: FINDING_RULE_VERSION, treatment: 'decision_rule' },
] as const;

const FINDING_THRESHOLD_IDS = new Set(FINDING_THRESHOLD_DEFINITIONS.map((definition) => definition.id));

export function unresolvedFindingThresholdRefs(run: FindingRun) {
  return [...new Set(run.findings.flatMap((finding) => [...finding.supportingEvidence, ...finding.counterEvidence, ...finding.unknowns].flatMap((item) => item.thresholdRefs)))]
    .filter((reference) => !FINDING_THRESHOLD_IDS.has(reference));
}

type DraftEvidence = Omit<FindingEvidenceItem, 'id'>;

export type FindingInput = {
  result: AF3Result;
  dataset: AgentAnalysisDataset;
  comparison: StructuralEnsembleComparison;
  uncertainRegions: UncertainRegion[];
  generatedAt?: string;
};

function hash(value: string) {
  let current = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    current ^= value.charCodeAt(index);
    current = Math.imul(current, 16777619);
  }
  return (current >>> 0).toString(36);
}

export const findingResultFingerprint = resultFingerprint;

export function isFindingRunCurrent(result: AF3Result, run?: FindingRun): run is FindingRun {
  if (!run) return false;
  return run.resultFingerprint === findingResultFingerprint(result)
    && run.engineVersion === FINDING_ENGINE_VERSION
    && run.ruleVersion === FINDING_RULE_VERSION
    && run.thresholdSetId === FINDING_THRESHOLD_SET_ID;
}

function evidence(
  role: DraftEvidence['role'],
  kind: string,
  label: string,
  displayValue: string,
  detail: string,
  options: Partial<Omit<DraftEvidence, 'role' | 'kind' | 'label' | 'displayValue' | 'detail'>> = {},
): DraftEvidence {
  return {
    role,
    kind,
    label,
    displayValue,
    detail,
    predictionIds: [],
    chainIds: [],
    residueRanges: [],
    methodId: kind,
    thresholdRefs: [],
    availability: 'available',
    inspectAction: { type: 'none' },
    ...options,
  };
}

function experimentalUnknown(chainIds: string[] = []): DraftEvidence {
  return evidence(
    'unknown',
    'provided_experimental_validation',
    'Experimental validation',
    'Not provided',
    'No experimental validation data was provided to this analysis.',
    { chainIds, availability: 'unavailable' },
  );
}

function ensembleUnknown(detail: string, predictionIds: string[] = []): DraftEvidence {
  return evidence('unknown', 'ensemble_scope', 'Interpretation boundary', 'Unknown', detail, {
    predictionIds,
    availability: 'not_applicable',
  });
}

function assessability(
  result: AF3Result,
  dataset: AgentAnalysisDataset,
  comparison: StructuralEnsembleComparison,
  state?: FindingAssessability['state'],
): FindingAssessability {
  const exclusions = comparison.models
    .filter((model) => model.globalRmsd === null)
    .map((model) => ({ predictionId: model.predictionId, reason: model.reason }));
  return {
    state: state ?? (comparison.assessable ? (exclusions.length ? 'partial' : 'assessable') : 'blocked'),
    evaluatedPredictionCount: comparison.models.filter((model) => model.globalRmsd !== null).length,
    totalPredictionCount: result.predictions.length,
    independentCoordinateSetCount: dataset.independentCoordinateSetCount,
    missingInputs: [],
    exclusions,
  };
}

function hasDominantStructuralGroup(comparison: StructuralEnsembleComparison) {
  return comparison.assessable && comparison.consensusCount > comparison.predictionCount / 2;
}

function rangesOverlap(left: ResidueRange, right: ResidueRange) {
  return left.chainId === right.chainId && left.start <= right.end && right.start <= left.end;
}

function findingId(type: FindingType, subject: FindingSubject, resultFingerprint: string) {
  const scope = [
    subject.label,
    ...[...subject.chainIds].sort(),
    ...[...subject.predictionIds].sort(),
    ...subject.residueRanges.map((range) => `${range.chainId}:${range.start}-${range.end}`).sort(),
  ].join('|');
  return `finding-${type}-${hash(`${resultFingerprint}|${type}|${scope}|${FINDING_RULE_VERSION}`)}`;
}

function makeFinding({
  presentation,
  type,
  subject,
  claim,
  summary,
  status,
  assessable,
  supporting,
  counter,
  unknowns,
  priority,
  result,
  resultFingerprint,
  generatedAt,
}: {
  presentation?: Finding['presentation'];
  type: FindingType;
  subject: FindingSubject;
  claim: string;
  summary: string;
  status: FindingStatus;
  assessable: FindingAssessability;
  supporting: DraftEvidence[];
  counter: DraftEvidence[];
  unknowns: DraftEvidence[];
  priority: FindingPriority;
  result: AF3Result;
  resultFingerprint: string;
  generatedAt: string;
}): Finding {
  const id = findingId(type, subject, resultFingerprint);
  const withIds = (items: DraftEvidence[], prefix: 'E' | 'C' | 'U'): FindingEvidenceItem[] => items.map((item, index) => ({
    ...item,
    id: `${id}:${prefix}${index + 1}`,
  }));
  const supportingEvidence = withIds(supporting, 'E');
  const counterEvidence = withIds(counter, 'C');
  const unknownEvidence = withIds(unknowns, 'U');
  const allEvidence = [...supportingEvidence, ...counterEvidence, ...unknownEvidence];
  const inspectActions = allEvidence.map((item) => item.inspectAction).filter((action) => action.type !== 'none');
  return {
    presentation,
    id,
    type,
    subject,
    claim,
    summary,
    status,
    assessability: assessable,
    supportingEvidence,
    counterEvidence,
    unknowns: unknownEvidence,
    inspectActions,
    priority,
    provenance: {
      engineVersion: FINDING_ENGINE_VERSION,
      ruleVersion: FINDING_RULE_VERSION,
      generatedAt,
      resultFingerprint,
      methodIds: [...new Set(allEvidence.map((item) => item.methodId))],
      thresholdSetId: FINDING_THRESHOLD_SET_ID,
      predictionIds: result.predictions.map((prediction) => prediction.id).sort(),
      wordingSource: 'deterministic_template',
    },
  };
}

function interfaceLabel(item: ConsensusInterfaceFact) {
  return `${item.chainA}–${item.chainB}`;
}

function interfaceSubject(item: ConsensusInterfaceFact, predictionIds: string[]): FindingSubject {
  return {
    label: `Interface ${interfaceLabel(item)}`,
    chainIds: [item.chainA, item.chainB],
    predictionIds,
    residueRanges: item.activeContactRanges,
  };
}

function interfaceAction(item: ConsensusInterfaceFact): FindingInspectAction {
  return { type: 'show_interface', chainIds: [item.chainA, item.chainB] };
}

function qualityFindings(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison } = input;
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  const subject: FindingSubject = { label: 'Prediction group', chainIds: [], predictionIds, residueRanges: [] };
  const baseAssessability = assessability(result, dataset, comparison);
  if (result.predictions.length === 1) {
    return [makeFinding({
      type: 'analysis_quality', subject,
      claim: 'Cross-model reproducibility cannot be assessed from one prediction.',
      summary: 'Single-model confidence and local structure remain inspectable, but agreement across predictions is unknown.',
      status: 'insufficient_data', assessable: { ...baseAssessability, state: 'blocked' },
      supporting: [],
      counter: [evidence('counter', 'prediction_count', 'Comparable predictions', '1', 'At least two independent predictions are required for reproducibility analysis.', { predictionIds })],
      unknowns: [ensembleUnknown('Agreement across independent AF3 predictions is unknown because only one prediction was provided.', predictionIds)],
      priority: { tier: 1, score: 1000, reason: 'Cross-model analysis is blocked.' },
      result, resultFingerprint, generatedAt,
    })];
  }
  if (dataset.independentCoordinateSetCount <= 1) {
    return [makeFinding({
      type: 'analysis_quality', subject,
      claim: 'Cross-model reproducibility is not assessable because the loaded predictions share identical coordinates.',
      summary: `${result.predictions.length} files were loaded, but they represent ${dataset.independentCoordinateSetCount} distinct coordinate set.`,
      status: 'quality_warning', assessable: { ...baseAssessability, state: 'blocked' },
      supporting: [],
      counter: [evidence('counter', 'independent_coordinate_sets', 'Distinct coordinate predictions', String(dataset.independentCoordinateSetCount), 'Repeated coordinates cannot provide independent structural reproducibility evidence.', { predictionIds, methodId: 'coordinate-fingerprint-v1' })],
      unknowns: [ensembleUnknown('Reproducibility across independently sampled structures remains unknown.', predictionIds)],
      priority: { tier: 1, score: 990, reason: 'Duplicate coordinates block ensemble inference.' },
      result, resultFingerprint, generatedAt,
    })];
  }
  if (!comparison.assessable) {
    return [makeFinding({
      type: 'analysis_quality', subject,
      claim: 'The loaded predictions could not be compared across a common structural scope.',
      summary: comparison.reason,
      status: 'quality_warning', assessable: { ...baseAssessability, state: 'blocked' },
      supporting: [],
      counter: [evidence('counter', 'structural_comparability', 'Structurally comparable predictions', `${baseAssessability.evaluatedPredictionCount}/${result.predictions.length}`, comparison.reason, { predictionIds, methodId: 'backbone-alignment-v1' })],
      unknowns: [ensembleUnknown('Cross-model structural agreement is unknown for the excluded predictions.', predictionIds)],
      priority: { tier: 1, score: 980, reason: 'Structural comparison is blocked.' },
      result, resultFingerprint, generatedAt,
    })];
  }
  if (!hasDominantStructuralGroup(comparison)) {
    return [makeFinding({
      type: 'analysis_quality', subject,
      claim: 'No dominant structural group was identified in the supplied prediction ensemble.',
      summary: 'Pairwise measurements remain inspectable, but the current deterministic thresholds do not support one stable arrangement as the ensemble consensus.',
      status: 'quality_warning', assessable: { ...baseAssessability, state: 'partial' },
      supporting: [],
      counter: [evidence('counter', 'dominant_cluster_size', 'Predictions in the largest structural group', `${comparison.consensusCount}/${comparison.predictionCount}`, 'A dominant group must contain more than half of the structurally comparable predictions.', { predictionIds, methodId: 'ensemble-cluster-v1', thresholdRefs: ['dominant-cluster-majority-v1'], inspectAction: { type: 'show_models' } })],
      unknowns: [ensembleUnknown('The supplied ensemble does not determine which structural arrangement, if any, best represents the system.', predictionIds)],
      priority: { tier: 2, score: 950, reason: 'No stable dominant structural arrangement.' },
      result, resultFingerprint, generatedAt,
    })];
  }
  const limitations = result.notices.filter(n => !/^(Synthetic teaching data:|Scenario:|Demo structure:)/.test(n));
  if (limitations.length) {
    return [makeFinding({
      type: 'analysis_quality', subject,
      claim: 'Some analyses are limited by the supplied result files.',
      summary: limitations[0],
      status: 'quality_warning', assessable: { ...baseAssessability, state: 'partial', missingInputs: limitations },
      supporting: [],
      counter: limitations.slice(0, 3).map((notice) => evidence('counter', 'input_notice', 'Input limitation', 'Review', notice, { predictionIds, methodId: 'af3-input-validation-v1' })),
      unknowns: [ensembleUnknown('Measurements that depend on missing inputs remain unknown.', predictionIds)],
      priority: { tier: 6, score: 200, reason: 'Partial input warning; unaffected Findings remain available.' },
      result, resultFingerprint, generatedAt,
    })];
  }
  return [];
}

function interfaceFindings(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison } = input;
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  return dataset.consensusInterfaces.map((item) => {
    const comparable = item.contactComparableCount;
    const supportingCount = item.similarContactCount ?? 0;
    const ratio = comparable ? supportingCount / comparable : 0;
    const assessableState = item.reproducibilityAssessable ? 'assessable' : 'blocked';
    const status: FindingStatus = !item.reproducibilityAssessable
      ? 'insufficient_data'
      : ratio >= FINDING_THRESHOLDS.interfaceConsensusFraction && (item.medianContactJaccard ?? 0) >= FINDING_THRESHOLDS.contactJaccard
        ? 'supported'
        : 'mixed';
    const action = interfaceAction(item);
    const supporting: DraftEvidence[] = [];
    const counter: DraftEvidence[] = [];
    if (item.reproducibilityAssessable) {
      supporting.push(evidence('supporting', 'interface_consensus_count', 'Predictions reproducing the interface', `${supportingCount}/${comparable}`, `${supportingCount} of ${comparable} contact-comparable predictions meet the versioned contact-overlap rule.`, { predictionIds, chainIds: [item.chainA, item.chainB], residueRanges: item.activeContactRanges, methodId: 'interface-consensus-v1', thresholdRefs: ['contact-jaccard-v1'], inspectAction: action }));
    }
    if (item.medianContactJaccard !== null) {
      const target = item.medianContactJaccard >= FINDING_THRESHOLDS.contactJaccard ? supporting : counter;
      target.push(evidence(target === supporting ? 'supporting' : 'counter', 'contact_jaccard', 'Median contact overlap', `${Math.round(item.medianContactJaccard * 100)}%`, 'Heavy-atom contact maps are compared against the deterministic consensus reference.', { predictionIds, chainIds: [item.chainA, item.chainB], methodId: 'heavy-atom-contact-jaccard-v1', thresholdRefs: ['contact-cutoff-5a', 'contact-jaccard-v1'], inspectAction: action }));
    }
    if (item.medianPae !== null) {
      const target = item.medianPae <= FINDING_THRESHOLDS.interfacePaeAngstrom ? supporting : counter;
      target.push(evidence(target === supporting ? 'supporting' : 'counter', 'interface_pae', 'Median interface PAE', `${item.medianPae.toFixed(1)} Å`, 'PAE describes uncertainty in relative placement, not experimental interaction.', { predictionIds, chainIds: [item.chainA, item.chainB], methodId: 'reciprocal-interface-pae-v1', thresholdRefs: ['interface-pae-context-v1'], inspectAction: { type: 'open_pae', chainIds: [item.chainA, item.chainB], residueRanges: item.activeContactRanges } }));
    }
    if (item.medianIptm !== null) {
      const target = item.medianIptm >= FINDING_THRESHOLDS.interfaceIptm ? supporting : counter;
      target.push(evidence(target === supporting ? 'supporting' : 'counter', 'interface_iptm', 'Median ipTM', item.medianIptm.toFixed(2), 'ipTM is contextual confidence evidence and does not establish binding.', { predictionIds, chainIds: [item.chainA, item.chainB], methodId: 'af3-iptm-summary-v1', thresholdRefs: ['interface-iptm-context-v1'], inspectAction: action }));
    }
    if (item.reproducibilityAssessable && supportingCount < comparable) {
      counter.unshift(evidence('counter', 'interface_nonconsensus_count', 'Predictions outside interface consensus', `${comparable - supportingCount}/${comparable}`, 'Not every contact-comparable prediction reproduces the consensus interface.', { predictionIds, chainIds: [item.chainA, item.chainB], methodId: 'interface-consensus-v1', thresholdRefs: ['contact-jaccard-v1'], inspectAction: { type: 'show_models' } }));
    }
    if (!item.reproducibilityAssessable) {
      counter.push(evidence('counter', 'interface_assessability', 'Contact-comparable predictions', String(comparable), 'At least two independent contact maps are required for interface reproducibility.', { predictionIds, chainIds: [item.chainA, item.chainB], availability: 'unavailable', methodId: 'interface-consensus-v1' }));
    }
    const label = interfaceLabel(item);
    const claim = status === 'supported'
      ? `The ${label} interface is reproduced across ${supportingCount} of ${comparable} comparable predictions.`
      : status === 'mixed'
        ? `The ${label} interface shows mixed reproducibility across the loaded predictions.`
        : item.activeContactRanges.length
          ? `The ${label} interface is present, but cross-model reproducibility cannot be assessed.`
          : `No heavy-atom contacts were observed for ${label} in the active model; cross-model reproducibility cannot be assessed.`;
    const missingPae = dataset.predictions.filter((prediction) => !prediction.hasPae).length;
    return makeFinding({
      type: 'interface_reproducibility',
      presentation: { interfaceContactState: item.activeContactRanges.length ? 'present' : 'absent' },
      subject: interfaceSubject(item, predictionIds),
      claim,
      summary: status === 'supported'
        ? 'Multiple distinct coordinate sets retain a similar local contact pattern; seed independence is not established.'
        : status === 'mixed'
          ? 'Some measurements support the local interface while other predictions or confidence evidence differ.'
          : 'The supplied ensemble does not contain enough independent comparable contact maps.',
      status,
      assessable: { ...assessability(result, dataset, comparison, assessableState), evaluatedPredictionCount: comparable },
      supporting,
      counter,
      unknowns: [
        experimentalUnknown([item.chainA, item.chainB]),
        ...(missingPae ? [evidence('unknown', 'provided_pae_availability', 'PAE availability', `${missingPae}/${dataset.predictions.length} unavailable`, `PAE was not available in ${missingPae} of ${dataset.predictions.length} supplied predictions; geometry evidence remains separate.`, { predictionIds, chainIds: [item.chainA, item.chainB], availability: 'unavailable', methodId: 'af3-input-validation-v1' })] : []),
      ],
      priority: status === 'supported'
        ? { tier: 3, score: 700 + Math.round(ratio * 100), reason: 'Reproducible structural interface.' }
        : status === 'mixed'
          ? { tier: 3, score: 620 + Math.round(ratio * 100), reason: 'Partially reproducible interface.' }
          : { tier: 6, score: 180, reason: 'Interface reproducibility is not assessable.' },
      result, resultFingerprint, generatedAt,
    });
  });
}

function localGlobalFinding(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison } = input;
  if (!comparison.assessable || comparison.medianGlobalRmsd === null || comparison.medianInterfaceRmsd === null) return [];
  if (comparison.medianInterfaceRmsd > FINDING_THRESHOLDS.interfaceRmsdAngstrom || comparison.medianGlobalRmsd <= FINDING_THRESHOLDS.globalRmsdAngstrom) return [];
  const chainIds = comparison.interfaceLabel?.split('–').filter(Boolean) ?? [];
  if (chainIds.length < 2) return [];
  const outliers = comparison.models.filter((model) => model.cluster === 'B' && model.globalRmsd !== null);
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  return [makeFinding({
    type: 'local_global_disagreement',
    subject: { label: `Interface ${chainIds.join('–')}`, chainIds, predictionIds, residueRanges: [] },
    claim: `The ${chainIds.join('–')} local interface is more consistent than the global arrangement.`,
    summary: 'Local interface geometry agrees more closely than the full-complex geometry across the loaded predictions.',
    status: 'supported',
    assessable: assessability(result, dataset, comparison),
    supporting: [
      evidence('supporting', 'interface_rmsd', 'Median interface RMSD', `${comparison.medianInterfaceRmsd.toFixed(2)} Å`, 'Interface RMSD is measured across the declared interface residues after structural alignment.', { predictionIds, chainIds, methodId: 'interface-rmsd-v1', thresholdRefs: ['interface-rmsd-v1'], inspectAction: { type: 'show_interface', chainIds: [chainIds[0], chainIds[1]] } }),
      ...(comparison.medianContactJaccard === null ? [] : [evidence('supporting', 'contact_jaccard', 'Median contact overlap', `${Math.round(comparison.medianContactJaccard * 100)}%`, 'The local contact map remains more consistent than the global arrangement.', { predictionIds, chainIds, methodId: 'heavy-atom-contact-jaccard-v1', thresholdRefs: ['contact-jaccard-v1'], inspectAction: { type: 'show_interface', chainIds: [chainIds[0], chainIds[1]] } })]),
      evidence('supporting', 'global_rmsd', 'Median global RMSD', `${comparison.medianGlobalRmsd.toFixed(2)} Å`, 'Whole-complex geometry differs more than the local interface.', { predictionIds, chainIds, methodId: 'global-backbone-rmsd-v1', thresholdRefs: ['global-rmsd-v1'], inspectAction: { type: 'show_models' } }),
      ...outliers.slice(0, 2).map((model) => evidence('supporting', 'prediction_outlier', `${model.label} differs from the consensus`, `${model.globalRmsd?.toFixed(2)} Å`, model.reason, { predictionIds: [model.predictionId], chainIds, methodId: 'ensemble-cluster-v1', inspectAction: { type: 'compare_prediction', predictionId: model.predictionId } })),
    ],
    counter: [],
    unknowns: [experimentalUnknown(chainIds)],
    priority: { tier: 2, score: 920, reason: 'Decision-changing local versus global disagreement.' },
    result, resultFingerprint, generatedAt,
  })];
}

function outlierFinding(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison } = input;
  if (!hasDominantStructuralGroup(comparison)) return [];
  const outliers = comparison.models.filter((model) => model.cluster === 'B' && model.globalRmsd !== null);
  if (!outliers.length) return [];
  const predictionIds = outliers.map((model) => model.predictionId);
  const label = outliers.length === 1 ? outliers[0].label : `${outliers.length} predictions`;
  const supporting = outliers.slice(0, 4).map((model) => evidence('supporting', 'prediction_outlier', model.label, `${model.globalRmsd?.toFixed(2)} Å global RMSD`, model.reason, { predictionIds: [model.predictionId], methodId: 'ensemble-cluster-v1', thresholdRefs: ['global-rmsd-v1'], inspectAction: { type: 'compare_prediction', predictionId: model.predictionId } }));
  const localCounter = outliers.find((model) => model.interfaceRmsd !== null && model.interfaceRmsd <= FINDING_THRESHOLDS.interfaceRmsdAngstrom);
  return [makeFinding({
    type: 'prediction_outlier',
    subject: { label: `${label} outlier`, chainIds: [], predictionIds, residueRanges: [] },
    claim: outliers.length === 1 ? `${label} differs from the dominant structural group.` : `${label} differ from the dominant structural group.`,
    summary: 'The outlier label describes disagreement within the loaded ensemble; it does not identify an incorrect model.',
    status: 'supported',
    assessable: assessability(result, dataset, comparison),
    supporting,
    counter: localCounter ? [evidence('counter', 'outlier_local_agreement', 'Local interface remains similar', `${localCounter.interfaceRmsd?.toFixed(2)} Å iRMSD`, 'An outlier can retain a similar local interface despite global disagreement.', { predictionIds: [localCounter.predictionId], methodId: 'interface-rmsd-v1', inspectAction: { type: 'compare_prediction', predictionId: localCounter.predictionId } })] : [],
    unknowns: [ensembleUnknown('Difference from the loaded ensemble does not establish that an outlier is incorrect.', predictionIds)],
    priority: { tier: 4, score: 610 + Math.min(outliers.length, 4) * 10, reason: 'Clear prediction outlier.' },
    result, resultFingerprint, generatedAt,
  })];
}

function uncertaintyFinding(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison, uncertainRegions } = input;
  const region = uncertainRegions.find((item) => item.severity === 'high') ?? uncertainRegions.find((item) => item.severity === 'moderate');
  if (!region) return [];
  const range: ResidueRange = region.range;
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  const interfaceScope = dataset.consensusInterfaces.find((item) => item.activeContactRanges.some((candidate) => rangesOverlap(range, candidate)));
  const overlapEvidence = interfaceScope ? evidence('supporting', 'uncertainty_interface_overlap', 'Interface overlap', `${interfaceScope.chainA}–${interfaceScope.chainB}`, 'The uncertain region overlaps the residue scope of an interface observed in the supplied predictions.', { predictionIds, chainIds: [interfaceScope.chainA, interfaceScope.chainB], residueRanges: [range], methodId: 'range-overlap-v1', inspectAction: { type: 'show_interface', chainIds: [interfaceScope.chainA, interfaceScope.chainB] } }) : undefined;
  return [makeFinding({
    type: 'local_uncertainty',
    subject: { label: `Chain ${range.chainId} ${range.start}–${range.end}`, chainIds: [range.chainId], predictionIds, residueRanges: [range] },
    claim: `Chain ${range.chainId} ${range.start}–${range.end} contains a ${region.severity} local uncertainty signal.`,
    summary: region.whyItMatters,
    status: 'supported',
    assessable: assessability(result, dataset, comparison, 'assessable'),
    supporting: [evidence('supporting', `local_${region.metric}`, region.metricLabel, region.valueLabel, region.detail, { predictionIds, chainIds: [range.chainId], residueRanges: [range], methodId: `uncertainty-${region.metric}-v1`, inspectAction: { type: 'show_residues', residueRanges: [range] } }), ...(overlapEvidence ? [overlapEvidence] : [])],
    counter: [],
    unknowns: [ensembleUnknown('A local uncertainty metric does not by itself establish that the surrounding interface or fold is incorrect.', predictionIds)],
    priority: { tier: 5, score: (region.severity === 'high' ? 560 : 520) + (interfaceScope ? 20 : 0), reason: `${region.severity} local uncertainty${interfaceScope ? ' overlapping an observed interface' : ''}.` },
    result, resultFingerprint, generatedAt,
  })];
}

function conflictFindings(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding[] {
  const { result, dataset, comparison } = input;
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  return dataset.consensusInterfaces.flatMap((item) => {
    if (!item.reproducibilityAssessable || item.medianContactJaccard === null) return [];
    const confidenceAvailable = item.medianIptm !== null || item.medianPae !== null;
    if (!confidenceAvailable) return [];
    const confidenceSupports = (item.medianIptm === null || item.medianIptm >= FINDING_THRESHOLDS.interfaceIptm)
      && (item.medianPae === null || item.medianPae <= FINDING_THRESHOLDS.interfacePaeAngstrom);
    const geometrySupports = item.medianContactJaccard >= FINDING_THRESHOLDS.contactJaccard
      && (item.similarContactCount ?? 0) / Math.max(1, item.contactComparableCount) >= FINDING_THRESHOLDS.interfaceConsensusFraction;
    if (confidenceSupports === geometrySupports) return [];
    const chainIds = [item.chainA, item.chainB];
    const confidenceEvidence: DraftEvidence[] = [];
    if (item.medianPae !== null) confidenceEvidence.push(evidence(item.medianPae <= FINDING_THRESHOLDS.interfacePaeAngstrom ? 'supporting' : 'counter', 'interface_pae', 'Median interface PAE', `${item.medianPae.toFixed(1)} Å`, `Interface PAE is ${item.medianPae <= FINDING_THRESHOLDS.interfacePaeAngstrom ? 'within' : 'outside'} the confidence context threshold (≤ ${FINDING_THRESHOLDS.interfacePaeAngstrom} Å).`, { predictionIds, chainIds, methodId: 'reciprocal-interface-pae-v1', thresholdRefs: ['interface-pae-context-v1'], inspectAction: { type: 'open_pae', chainIds, residueRanges: item.activeContactRanges } }));
    if (item.medianIptm !== null) confidenceEvidence.push(evidence(item.medianIptm >= FINDING_THRESHOLDS.interfaceIptm ? 'supporting' : 'counter', 'interface_iptm', 'Median ipTM', item.medianIptm.toFixed(2), `ipTM is ${item.medianIptm >= FINDING_THRESHOLDS.interfaceIptm ? 'within' : 'outside'} the confidence context threshold (≥ ${FINDING_THRESHOLDS.interfaceIptm}).`, { predictionIds, chainIds, methodId: 'af3-iptm-summary-v1', thresholdRefs: ['interface-iptm-context-v1'], inspectAction: interfaceAction(item) }));
    const geometryEvidence = evidence(geometrySupports ? 'supporting' : 'counter', 'interface_consensus_count', 'Predictions reproducing contacts', `${item.similarContactCount ?? 0}/${item.contactComparableCount}`, `Median contact overlap is ${Math.round(item.medianContactJaccard * 100)}%. Agreement must also hold across at least 80% of comparable models; valid zero-contact models remain in the denominator.`, { predictionIds, chainIds, methodId: 'heavy-atom-contact-jaccard-v1', inspectAction: interfaceAction(item) });
    return [makeFinding({
      type: 'confidence_geometry_conflict',
      subject: interfaceSubject(item, predictionIds),
      claim: `Confidence metrics and cross-model geometry disagree for the ${interfaceLabel(item)} interface.`,
      summary: confidenceSupports
        ? 'Interface confidence is favorable, but the contact pattern is not consistently reproduced.'
        : 'The contact pattern is reproduced more consistently than the available confidence metrics suggest.',
      status: 'mixed',
      assessable: assessability(result, dataset, comparison),
      supporting: [...confidenceEvidence.filter(e => e.role === 'supporting'), ...(geometrySupports ? [geometryEvidence] : [])],
      counter: [...confidenceEvidence.filter(e => e.role === 'counter'), ...(!geometrySupports ? [geometryEvidence] : [])],
      unknowns: [experimentalUnknown(chainIds)],
      priority: { tier: 2, score: 880, reason: 'Decision-changing confidence versus geometry conflict.' },
      result, resultFingerprint, generatedAt,
    })];
  });
}

function fallbackFinding(input: FindingInput, resultFingerprint: string, generatedAt: string): Finding {
  const { result, dataset, comparison } = input;
  const predictionIds = result.predictions.map((prediction) => prediction.id);
  return makeFinding({
    type: 'analysis_quality',
    subject: { label: 'Prediction group', chainIds: [], predictionIds, residueRanges: [] },
    claim: 'No priority structural Finding met the current deterministic rules.',
    summary: 'The loaded measurements remain available for inspection, but FoldLens did not promote a structural feature above the current thresholds.',
    status: 'insufficient_data',
    assessable: assessability(result, dataset, comparison, comparison.assessable ? 'assessable' : 'blocked'),
    supporting: [],
    counter: [],
    unknowns: [ensembleUnknown('A result below the current Finding thresholds is not evidence that no meaningful structural feature exists.', predictionIds)],
    priority: { tier: 6, score: 1, reason: 'Deterministic empty state.' },
    result, resultFingerprint, generatedAt,
  });
}

export function buildFindingRun(input: FindingInput): FindingRun {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const resultFingerprint = findingResultFingerprint(input.result);
  const candidates = [
    ...qualityFindings(input, resultFingerprint, generatedAt),
    ...localGlobalFinding(input, resultFingerprint, generatedAt),
    ...conflictFindings(input, resultFingerprint, generatedAt),
    ...interfaceFindings(input, resultFingerprint, generatedAt),
    ...outlierFinding(input, resultFingerprint, generatedAt),
    ...uncertaintyFinding(input, resultFingerprint, generatedAt),
  ];
  const findings = (candidates.length ? candidates : [fallbackFinding(input, resultFingerprint, generatedAt)]).sort((left, right) => (
    left.priority.tier - right.priority.tier
    || right.priority.score - left.priority.score
    || left.id.localeCompare(right.id)
  ));
  return {
    id: `finding-run-${hash(`${resultFingerprint}|${FINDING_ENGINE_VERSION}|${FINDING_RULE_VERSION}|${FINDING_THRESHOLD_SET_ID}`)}`,
    resultFingerprint,
    engineVersion: FINDING_ENGINE_VERSION,
    ruleVersion: FINDING_RULE_VERSION,
    thresholdSetId: FINDING_THRESHOLD_SET_ID,
    generatedAt,
    findings,
    primaryFindingId: findings[0]?.id ?? null,
    qualityNotices: input.result.notices,
    referencePredictionId: input.comparison.referencePredictionId,
  };
}

export function findingStatusLabel(status: FindingStatus) {
  if (status === 'supported') return 'Supported';
  if (status === 'mixed') return 'Mixed evidence';
  if (status === 'quality_warning') return 'Quality warning';
  return 'Insufficient data';
}

export function findingTypeLabel(type: FindingType) {
  if (type === 'analysis_quality') return 'Analysis quality';
  if (type === 'interface_reproducibility') return 'Interface reproducibility';
  if (type === 'local_global_disagreement') return 'Local–global disagreement';
  if (type === 'prediction_outlier') return 'Prediction outlier';
  if (type === 'local_uncertainty') return 'Local uncertainty';
  return 'Confidence–geometry conflict';
}
