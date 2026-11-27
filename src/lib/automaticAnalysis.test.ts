import { describe, expect, it } from 'vitest';
import { demoResult } from './demo';
import { buildAutomaticAnalysis } from './automaticAnalysis';
import { buildCompleteAnalysisDataset } from './agentDataset';
import { buildAnalysisFacts } from './analysis';
import { inferDomains } from './domains';
import { buildUncertainRegions, type UncertaintyMetric } from './uncertainty';
import { buildDeterministicStructuralEnsembleComparison } from './structureComparison';
import { buildFindingRun } from './findings';

describe('automatic Finding analysis pipeline', () => {
  it('uses one shared deterministic pipeline for product and calibration', () => {
    const first = buildAutomaticAnalysis(demoResult);
    const restored = buildAutomaticAnalysis(demoResult, first.run);
    expect(first.run.primaryFindingId).toBeTruthy();
    expect(first.referencePrediction.id).toBe(first.comparison.referencePredictionId);
    expect(restored.run).toBe(first.run);
  });

  it('keeps the same scientific output while avoiding a second medoid scan', () => {
    const baseComparison = buildDeterministicStructuralEnsembleComparison(demoResult);
    const baseReference = demoResult.predictions.find((item) => item.id === baseComparison.referencePredictionId)!;
    const dataset = buildCompleteAnalysisDataset(demoResult, baseReference);
    const primaryInterface = [...dataset.consensusInterfaces].sort((left, right) => (
      Number(right.reproducibilityAssessable) - Number(left.reproducibilityAssessable)
      || (right.medianContactJaccard ?? -1) - (left.medianContactJaccard ?? -1)
      || right.contactComparableCount - left.contactComparableCount
      || `${left.chainA}-${left.chainB}`.localeCompare(`${right.chainA}-${right.chainB}`)
    ))[0];
    const interfaceChains = primaryInterface ? [primaryInterface.chainA, primaryInterface.chainB] as [string, string] : undefined;
    const legacyComparison = buildDeterministicStructuralEnsembleComparison(demoResult, interfaceChains);
    const legacyReference = demoResult.predictions.find((item) => item.id === legacyComparison.referencePredictionId)!;
    const legacyDataset = buildCompleteAnalysisDataset(demoResult, legacyReference);
    const facts = buildAnalysisFacts(demoResult, legacyReference, null, inferDomains(demoResult, legacyReference));
    const regions = (['plddt', 'pae', 'disagreement'] as UncertaintyMetric[])
      .flatMap((metric) => buildUncertainRegions(metric, facts, legacyDataset, legacyComparison))
      .filter((region, index, all) => all.findIndex((candidate) => candidate.id === region.id) === index);
    const legacyRun = buildFindingRun({ result: demoResult, dataset: legacyDataset, comparison: legacyComparison, uncertainRegions: regions, generatedAt: '2026-08-30T00:00:00.000Z' });
    const optimized = buildAutomaticAnalysis(demoResult);
    const optimizedRun = buildFindingRun({
      result: demoResult,
      dataset: optimized.dataset,
      comparison: optimized.comparison,
      uncertainRegions: optimized.regions,
      generatedAt: '2026-08-30T00:00:00.000Z',
    });

    expect(optimized.referencePrediction.id).toBe(legacyReference.id);
    expect(optimized.comparison).toEqual(legacyComparison);
    expect(optimized.dataset).toEqual(legacyDataset);
    expect(optimizedRun).toEqual(legacyRun);
  });
});
