import type { FindingStatus, FindingType } from '../types/findings';
import { buildFindingRun, FINDING_THRESHOLDS, unresolvedFindingThresholdRefs, type FindingInput } from './findings';

export type FindingCalibrationCase = {
  id: string;
  description: string;
  input: FindingInput;
  expectedPrimaryType: FindingType;
  expectedPrimaryStatus?: FindingStatus;
  requiredEvidenceKinds?: string[];
};

export type FindingCalibrationResult = {
  id: string;
  passed: boolean;
  expectedPrimaryType: FindingType;
  expectedPrimaryStatus?: FindingStatus;
  observedPrimaryType: FindingType;
  observedPrimaryStatus: FindingStatus;
  deviations: string[];
  findingRunId: string;
};

export type FindingCalibrationObservation = {
  id: string;
  medianGlobalRmsd: number | null;
  medianInterfaceRmsd: number | null;
  medianContactJaccard: number | null;
  ambiguousChainCorrespondenceCount: number;
  orientationAssessableModelCount: number;
  orientationModelCount: number;
};

export type FindingCalibrationSummary = {
  caseCount: number;
  passedCount: number;
  failedCount: number;
  passRate: number;
  expectedTypeCounts: Partial<Record<FindingType, number>>;
  observedTypeCounts: Partial<Record<FindingType, number>>;
  confusionMatrix: Array<{ expected: FindingType; observed: FindingType; count: number }>;
  qualityWarningPrimaryCount: number;
  qualityWarningPrimaryRate: number;
  nearThreshold: Array<{ id: string; metric: 'global_rmsd' | 'interface_rmsd' | 'contact_jaccard'; value: number; threshold: number; margin: number }>;
  ambiguousChainCorrespondenceCaseIds: string[];
  orientationCoverage: { assessableModelCount: number; modelCount: number; rate: number | null };
};

function increment<T extends string>(counts: Partial<Record<T, number>>, key: T) {
  counts[key] = (counts[key] ?? 0) + 1;
}

/**
 * Summarizes labelled outcomes without tuning any threshold. Near-threshold
 * cases are review prompts, not automatic evidence for changing a rule.
 */
export function summarizeFindingCalibration(
  results: FindingCalibrationResult[],
  observations: FindingCalibrationObservation[] = [],
): FindingCalibrationSummary {
  const passedCount = results.filter((item) => item.passed).length;
  const expectedTypeCounts: Partial<Record<FindingType, number>> = {};
  const observedTypeCounts: Partial<Record<FindingType, number>> = {};
  const confusionCounts = new Map<string, { expected: FindingType; observed: FindingType; count: number }>();
  results.forEach((item) => {
    increment(expectedTypeCounts, item.expectedPrimaryType);
    increment(observedTypeCounts, item.observedPrimaryType);
    const key = `${item.expectedPrimaryType}|${item.observedPrimaryType}`;
    const entry = confusionCounts.get(key) ?? { expected: item.expectedPrimaryType, observed: item.observedPrimaryType, count: 0 };
    entry.count += 1;
    confusionCounts.set(key, entry);
  });
  const nearThreshold = observations.flatMap((item) => {
    const metrics = [
      { metric: 'global_rmsd' as const, value: item.medianGlobalRmsd, threshold: FINDING_THRESHOLDS.globalRmsdAngstrom, tolerance: 0.25 },
      { metric: 'interface_rmsd' as const, value: item.medianInterfaceRmsd, threshold: FINDING_THRESHOLDS.interfaceRmsdAngstrom, tolerance: 0.25 },
      { metric: 'contact_jaccard' as const, value: item.medianContactJaccard, threshold: FINDING_THRESHOLDS.contactJaccard, tolerance: 0.05 },
    ];
    return metrics.flatMap(({ metric, value, threshold, tolerance }) => value !== null && Math.abs(value - threshold) <= tolerance
      ? [{ id: item.id, metric, value, threshold, margin: value - threshold }]
      : []);
  }).sort((left, right) => left.id.localeCompare(right.id) || left.metric.localeCompare(right.metric));
  const orientationAssessableModelCount = observations.reduce((sum, item) => sum + item.orientationAssessableModelCount, 0);
  const orientationModelCount = observations.reduce((sum, item) => sum + item.orientationModelCount, 0);
  const qualityWarningPrimaryCount = results.filter((item) => item.observedPrimaryStatus === 'quality_warning').length;
  return {
    caseCount: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    passRate: results.length ? passedCount / results.length : 0,
    expectedTypeCounts,
    observedTypeCounts,
    confusionMatrix: [...confusionCounts.values()].sort((left, right) => left.expected.localeCompare(right.expected) || left.observed.localeCompare(right.observed)),
    qualityWarningPrimaryCount,
    qualityWarningPrimaryRate: results.length ? qualityWarningPrimaryCount / results.length : 0,
    nearThreshold,
    ambiguousChainCorrespondenceCaseIds: observations.filter((item) => item.ambiguousChainCorrespondenceCount > 0).map((item) => item.id).sort(),
    orientationCoverage: {
      assessableModelCount: orientationAssessableModelCount,
      modelCount: orientationModelCount,
      rate: orientationModelCount ? orientationAssessableModelCount / orientationModelCount : null,
    },
  };
}

/**
 * Runs a labelled AF3 validation corpus through the same deterministic engine
 * used by the product. Corpus owners supply the expected scientific outcome;
 * this function records deviations without tuning thresholds in place.
 */
export function evaluateFindingCalibration(cases: FindingCalibrationCase[]): FindingCalibrationResult[] {
  return cases.map((candidate) => {
    const run = buildFindingRun(candidate.input);
    const finding = run.findings.find((item) => item.id === run.primaryFindingId) ?? run.findings[0];
    const evidenceKinds = new Set([...finding.supportingEvidence, ...finding.counterEvidence, ...finding.unknowns].map((item) => item.kind));
    const deviations = [
      ...(finding.type === candidate.expectedPrimaryType ? [] : [`Expected primary type ${candidate.expectedPrimaryType}; observed ${finding.type}.`]),
      ...(!candidate.expectedPrimaryStatus || finding.status === candidate.expectedPrimaryStatus ? [] : [`Expected status ${candidate.expectedPrimaryStatus}; observed ${finding.status}.`]),
      ...(candidate.requiredEvidenceKinds ?? []).filter((kind) => !evidenceKinds.has(kind)).map((kind) => `Missing required evidence kind ${kind}.`),
      ...unresolvedFindingThresholdRefs(run).map((reference) => `Unknown threshold reference ${reference}.`),
    ];
    return {
      id: candidate.id,
      passed: deviations.length === 0,
      expectedPrimaryType: candidate.expectedPrimaryType,
      expectedPrimaryStatus: candidate.expectedPrimaryStatus,
      observedPrimaryType: finding.type,
      observedPrimaryStatus: finding.status,
      deviations,
      findingRunId: run.id,
    };
  });
}
