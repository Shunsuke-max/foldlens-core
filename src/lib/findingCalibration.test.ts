import { describe, expect, it } from 'vitest';
import { demoResult } from './demo';
import { buildCompleteAnalysisDataset } from './agentDataset';
import { evaluateFindingCalibration, summarizeFindingCalibration, type FindingCalibrationResult } from './findingCalibration';
import { buildDeterministicStructuralEnsembleComparison } from './structureComparison';

describe('Finding calibration harness', () => {
  it('records a labelled corpus deviation without mutating rules', () => {
    const comparison = buildDeterministicStructuralEnsembleComparison(demoResult);
    const reference = demoResult.predictions.find((item) => item.id === comparison.referencePredictionId) ?? demoResult.predictions[0];
    const input = { result: demoResult, dataset: buildCompleteAnalysisDataset(demoResult, reference), comparison, uncertainRegions: [], generatedAt: '2026-08-30T00:00:00.000Z' };
    const [matching, deliberateMismatch] = evaluateFindingCalibration([
      { id: 'duplicate-demo', description: 'Duplicate coordinates must block reproducibility.', input, expectedPrimaryType: 'analysis_quality', expectedPrimaryStatus: 'quality_warning', requiredEvidenceKinds: ['independent_coordinate_sets'] },
      { id: 'deliberate-mismatch', description: 'Harness reports expectation drift.', input, expectedPrimaryType: 'prediction_outlier' },
    ]);
    expect(matching).toMatchObject({ passed: true, deviations: [] });
    expect(deliberateMismatch.passed).toBe(false);
    expect(deliberateMismatch.deviations[0]).toContain('Expected primary type');
  });

  it('summarizes confusion, warning frequency, boundary cases, and orientation coverage', () => {
    const results: FindingCalibrationResult[] = [
      { id: 'a', passed: true, expectedPrimaryType: 'interface_reproducibility', observedPrimaryType: 'interface_reproducibility', expectedPrimaryStatus: 'supported', observedPrimaryStatus: 'supported', deviations: [], findingRunId: 'run-a' },
      { id: 'b', passed: false, expectedPrimaryType: 'prediction_outlier', observedPrimaryType: 'analysis_quality', observedPrimaryStatus: 'quality_warning', deviations: ['Mismatch'], findingRunId: 'run-b' },
    ];
    const summary = summarizeFindingCalibration(results, [
      { id: 'a', medianGlobalRmsd: 2.3, medianInterfaceRmsd: 1, medianContactJaccard: 0.52, ambiguousChainCorrespondenceCount: 0, orientationAssessableModelCount: 4, orientationModelCount: 4 },
      { id: 'b', medianGlobalRmsd: 5, medianInterfaceRmsd: 2.8, medianContactJaccard: 0.2, ambiguousChainCorrespondenceCount: 1, orientationAssessableModelCount: 0, orientationModelCount: 4 },
    ]);
    expect(summary).toMatchObject({ caseCount: 2, passedCount: 1, qualityWarningPrimaryCount: 1 });
    expect(summary.confusionMatrix).toContainEqual({ expected: 'prediction_outlier', observed: 'analysis_quality', count: 1 });
    expect(summary.nearThreshold.map((item) => `${item.id}:${item.metric}`)).toEqual(['a:contact_jaccard', 'a:global_rmsd', 'b:interface_rmsd']);
    expect(summary.ambiguousChainCorrespondenceCaseIds).toEqual(['b']);
    expect(summary.orientationCoverage).toEqual({ assessableModelCount: 4, modelCount: 8, rate: 0.5 });
  });
});
