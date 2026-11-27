import { describe, expect, it } from 'vitest';
import { demoResult } from './demo';
import { buildCompleteAnalysisDataset } from './agentDataset';
import { buildFindingRun, findingResultFingerprint } from './findings';
import { buildDeterministicStructuralEnsembleComparison } from './structureComparison';
import type { AF3Result } from '../types/af3';

function runFor(result: AF3Result) {
  const comparison = buildDeterministicStructuralEnsembleComparison(result);
  const reference = result.predictions.find((item) => item.id === comparison.referencePredictionId) ?? result.predictions[0];
  const dataset = buildCompleteAnalysisDataset(result, reference);
  return buildFindingRun({ result, dataset, comparison, uncertainRegions: [], generatedAt: '2026-08-30T00:00:00.000Z' });
}

describe('deterministic Finding generation', () => {
  it('promotes duplicate coordinates as a quality warning instead of claiming reproducibility', () => {
    const run = runFor(demoResult);
    const primary = run.findings.find((item) => item.id === run.primaryFindingId);
    expect(primary?.type).toBe('analysis_quality');
    expect(primary?.status).toBe('quality_warning');
    expect(primary?.claim).toContain('identical coordinates');
    expect(primary?.supportingEvidence).toHaveLength(0);
    expect(primary?.unknowns[0].detail).toContain('independently sampled structures');
  });

  it('uses an insufficient-data state for a single prediction', () => {
    const result = { ...demoResult, predictions: demoResult.predictions.slice(0, 1) };
    const run = runFor(result);
    const primary = run.findings[0];
    expect(primary.type).toBe('analysis_quality');
    expect(primary.status).toBe('insufficient_data');
    expect(primary.assessability.state).toBe('blocked');
    expect(primary.unknowns[0].detail).toContain('only one prediction');
  });

  it('keeps Finding identity and priority independent of prediction ordering', () => {
    const forward = runFor(demoResult);
    const reverse = runFor({ ...demoResult, predictions: [...demoResult.predictions].reverse() });
    expect(forward.primaryFindingId).toBe(reverse.primaryFindingId);
    expect(forward.findings.map((item) => item.id)).toEqual(reverse.findings.map((item) => item.id));
  });

  it('never emits the forbidden contradicted status', () => {
    const run = runFor(demoResult);
    expect(run.findings.every((finding) => finding.status !== ('contradicted' as never))).toBe(true);
  });

  it('fingerprints AF3 content rather than only file lengths', () => {
    const original = findingResultFingerprint(demoResult);
    const changed = findingResultFingerprint({
      ...demoResult,
      predictions: [{
        ...demoResult.predictions[0],
        summary: { ...demoResult.predictions[0].summary, rankingScore: (demoResult.predictions[0].summary.rankingScore ?? 0) - 0.01 },
      }, ...demoResult.predictions.slice(1)],
    });
    expect(changed).not.toBe(original);
  });

  it('keeps the content fingerprint independent of prediction order', () => {
    expect(findingResultFingerprint({ ...demoResult, predictions: [...demoResult.predictions].reverse() }))
      .toBe(findingResultFingerprint(demoResult));
  });
});
