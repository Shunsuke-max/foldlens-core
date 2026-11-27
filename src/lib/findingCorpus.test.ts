import { describe, expect, it } from 'vitest';
import type { AF3Result, Prediction, ResidueRange } from '../types/af3';
import type { AgentAnalysisDataset, AgentPredictionFacts, ConsensusInterfaceFact } from '../types/analysis';
import type { StructuralComparisonModel, StructuralEnsembleComparison } from './structureComparison';
import type { UncertainRegion } from './uncertainty';
import { buildFindingRun, isFindingRunCurrent, type FindingInput } from './findings';

const chains = [
  { id: 'A', label: 'A', kind: 'protein' as const, color: '#67d9ff' },
  { id: 'B', label: 'B', kind: 'protein' as const, color: '#b9e769' },
];

function prediction(index: number): Prediction {
  return { id: `model-${index}`, label: `Model ${index}`, path: `model-${index}.cif`, cif: `data_model_${index}\n# ${'x'.repeat(index)}`, summary: {} };
}

function result(count = 3, notices: string[] = []): AF3Result {
  return { jobName: 'validation-case', sourceName: 'synthetic-corpus', predictions: Array.from({ length: count }, (_, index) => prediction(index + 1)), chains, notices };
}

function predictionFacts(item: Prediction, options: { hasPae?: boolean; hasPlddt?: boolean } = {}): AgentPredictionFacts {
  return {
    predictionId: item.id, label: item.label, seed: null, sample: null, rankingScore: null, ptm: null, iptm: null, hasClash: null,
    hasPae: options.hasPae ?? true, hasPlddt: options.hasPlddt ?? true, lowConfidenceRegions: [], domains: [], selection: null, interfaces: [],
  };
}

function consensusInterface(overrides: Partial<ConsensusInterfaceFact> = {}): ConsensusInterfaceFact {
  return {
    chainA: 'A', chainB: 'B', predictionCount: 3, confidenceEvaluatedCount: 3, confidenceSupportedCount: 3,
    contactComparableCount: 3, similarContactCount: 3, medianContactJaccard: 0.82, medianIptm: 0.81, medianPae: 3.7,
    reproducibilityAssessable: true,
    activeContactRanges: [{ chainId: 'A', start: 10, end: 18 }, { chainId: 'B', start: 42, end: 50 }],
    ...overrides,
  };
}

function model(item: Prediction, overrides: Partial<StructuralComparisonModel> = {}): StructuralComparisonModel {
  return {
    predictionId: item.id, label: item.label, alignedResidues: 100, globalRmsd: 0.6, interfaceRmsd: 0.4,
    contactJaccard: 0.82, included: true, cluster: 'A', reason: 'Comparable.', residueDisplacements: [], ...overrides,
  };
}

function comparison(source: AF3Result, overrides: Partial<StructuralEnsembleComparison> = {}): StructuralEnsembleComparison {
  return {
    referencePredictionId: source.predictions[0].id,
    referenceLabel: source.predictions[0].label,
    predictionCount: source.predictions.length,
    independentCoordinateSetCount: source.predictions.length,
    assessable: source.predictions.length > 1,
    reason: 'Synthetic comparable ensemble.',
    interfaceLabel: 'A–B',
    models: source.predictions.map((item) => model(item)),
    consensusCount: source.predictions.length,
    medianGlobalRmsd: 0.6,
    medianInterfaceRmsd: 0.4,
    medianContactJaccard: 0.82,
    ...overrides,
  };
}

function dataset(source: AF3Result, options: { interfaces?: ConsensusInterfaceFact[]; independent?: number; hasPae?: boolean; hasPlddt?: boolean } = {}): AgentAnalysisDataset {
  return {
    jobName: source.jobName,
    activePredictionId: source.predictions[0].id,
    predictionCount: source.predictions.length,
    independentCoordinateSetCount: options.independent ?? source.predictions.length,
    predictions: source.predictions.map((item) => predictionFacts(item, options)),
    consensusInterfaces: options.interfaces ?? [consensusInterface({ predictionCount: source.predictions.length, confidenceEvaluatedCount: source.predictions.length, confidenceSupportedCount: source.predictions.length, contactComparableCount: source.predictions.length, similarContactCount: source.predictions.length })],
  };
}

function uncertain(range: ResidueRange): UncertainRegion {
  return { id: `plddt:${range.chainId}:${range.start}-${range.end}`, range, metric: 'plddt', metricLabel: 'Mean pLDDT', value: 42, valueLabel: '42 · very low', severity: 'high', whyItMatters: 'Residue-level interpretation needs caution.', detail: 'Synthetic pLDDT fixture.' };
}

function input(options: {
  result?: AF3Result;
  dataset?: AgentAnalysisDataset;
  comparison?: StructuralEnsembleComparison;
  uncertainRegions?: UncertainRegion[];
} = {}): FindingInput {
  const source = options.result ?? result();
  return {
    result: source,
    dataset: options.dataset ?? dataset(source),
    comparison: options.comparison ?? comparison(source),
    uncertainRegions: options.uncertainRegions ?? [],
    generatedAt: '2026-08-30T00:00:00.000Z',
  };
}

const primary = (candidate: FindingInput) => {
  const run = buildFindingRun(candidate);
  return { run, finding: run.findings.find((item) => item.id === run.primaryFindingId) ?? run.findings[0] };
};

describe('Finding scientific boundary corpus', () => {
  it('01 supported interface reproducibility', () => {
    expect(primary(input()).finding).toMatchObject({ type: 'interface_reproducibility', status: 'supported' });
  });

  it('02 local interface versus global arrangement disagreement', () => {
    const source = result();
    const value = primary(input({ result: source, comparison: comparison(source, { medianGlobalRmsd: 3.4, medianInterfaceRmsd: 0.8 }) })).finding;
    expect(value.type).toBe('local_global_disagreement');
    expect(value.status).toBe('supported');
    expect(value.supportingEvidence.some(e => e.kind === 'global_rmsd')).toBe(true);
    expect(value.counterEvidence).toHaveLength(0);
  });

  it('03 one structural outlier within a dominant group', () => {
    const source = result(4);
    const models = source.predictions.map((item, index) => model(item, index === 3 ? { globalRmsd: 4.2, included: false, cluster: 'B', reason: 'Outside threshold.' } : {}));
    const value = primary(input({ result: source, dataset: dataset(source, { interfaces: [] }), comparison: comparison(source, { models, consensusCount: 3 }) })).finding;
    expect(value.type).toBe('prediction_outlier');
    expect(value.claim).toContain('differs from the dominant structural group');
  });

  it('04 confidence and geometry conflict', () => {
    const source = result();
    const conflicting = consensusInterface({ medianContactJaccard: 0.2, similarContactCount: 1, medianIptm: 0.85, medianPae: 3.2 });
    expect(primary(input({ result: source, dataset: dataset(source, { interfaces: [conflicting] }) })).finding.type).toBe('confidence_geometry_conflict');
  });

  it('05 local uncertainty away from an interface', () => {
    const source = result();
    const value = primary(input({ result: source, dataset: dataset(source, { interfaces: [] }), uncertainRegions: [uncertain({ chainId: 'A', start: 70, end: 80 })] })).finding;
    expect(value.type).toBe('local_uncertainty');
    expect(value.supportingEvidence.some((item) => item.kind === 'uncertainty_interface_overlap')).toBe(false);
  });

  it('06 local uncertainty overlapping an observed interface', () => {
    const source = result();
    const candidate = input({ result: source, uncertainRegions: [uncertain({ chainId: 'A', start: 12, end: 16 })] });
    const finding = buildFindingRun(candidate).findings.find((item) => item.type === 'local_uncertainty');
    expect(finding?.supportingEvidence.some((item) => item.kind === 'uncertainty_interface_overlap')).toBe(true);
  });

  it('07 one prediction blocks reproducibility', () => {
    const source = result(1);
    const value = primary(input({ result: source, dataset: dataset(source, { independent: 1 }), comparison: comparison(source, { assessable: false, independentCoordinateSetCount: 1, consensusCount: 0 }) })).finding;
    expect(value).toMatchObject({ type: 'analysis_quality', status: 'insufficient_data', assessability: { state: 'blocked' } });
  });

  it('08 duplicate coordinates are not treated as independent evidence', () => {
    const source = result();
    const value = primary(input({ result: source, dataset: dataset(source, { independent: 1 }), comparison: comparison(source, { assessable: false, independentCoordinateSetCount: 1, consensusCount: 0, reason: 'Identical coordinates.' }) })).finding;
    expect(value).toMatchObject({ type: 'analysis_quality', status: 'quality_warning' });
    expect(value.claim).toContain('identical coordinates');
  });

  it('09 missing PAE remains explicitly unavailable while geometry continues', () => {
    const source = result();
    const value = primary(input({ result: source, dataset: dataset(source, { hasPae: false, interfaces: [consensusInterface({ medianPae: null })] }) })).finding;
    expect(value.type).toBe('interface_reproducibility');
    expect(value.unknowns.some((item) => item.kind === 'provided_pae_availability' && item.availability === 'unavailable')).toBe(true);
  });

  it('10 missing pLDDT does not create a zero-valued uncertainty Finding', () => {
    const source = result();
    const run = buildFindingRun(input({ result: source, dataset: dataset(source, { hasPlddt: false }) }));
    expect(run.findings.some((item) => item.type === 'local_uncertainty')).toBe(false);
  });

  it('11 mismatched chain sets expose structural exclusions', () => {
    const source = result();
    const models = source.predictions.map((item, index) => model(item, index ? { globalRmsd: null, included: false, cluster: 'unavailable', reason: 'No compatible chain scope.' } : {}));
    const value = primary(input({ result: source, comparison: comparison(source, { assessable: false, models, consensusCount: 0, reason: 'Fewer than two predictions share a compatible chain scope.' }) })).finding;
    expect(value.type).toBe('analysis_quality');
    expect(value.assessability.exclusions).toHaveLength(2);
  });

  it('12 incomplete residue correspondence reports the matched-scope limitation', () => {
    const source = result();
    const models = source.predictions.map((item, index) => model(item, index ? { alignedResidues: 2, globalRmsd: null, included: false, cluster: 'unavailable', reason: 'Only 2 matching backbone residues were found.' } : {}));
    const value = primary(input({ result: source, comparison: comparison(source, { assessable: false, models, consensusCount: 0, reason: 'Insufficient residue correspondence.' }) })).finding;
    expect(value.counterEvidence[0].detail).toContain('Insufficient residue correspondence');
    expect(value.assessability.exclusions[0].reason).toContain('2 matching backbone residues');
  });

  it('13 no assessable interface does not invent reproducibility', () => {
    const source = result();
    const unavailable = consensusInterface({ contactComparableCount: 1, similarContactCount: null, medianContactJaccard: null, reproducibilityAssessable: false });
    const value = primary(input({ result: source, dataset: dataset(source, { interfaces: [unavailable] }) })).finding;
    expect(value).toMatchObject({ type: 'interface_reproducibility', status: 'insufficient_data' });
    expect(value.supportingEvidence.some((item) => item.kind === 'interface_consensus_count')).toBe(false);
  });

  it('14 no dominant cluster is a quality warning, not an outlier verdict', () => {
    const source = result();
    const models = source.predictions.map((item, index) => model(item, index ? { included: false, cluster: 'B', globalRmsd: 4 + index } : {}));
    const { run, finding } = primary(input({ result: source, dataset: dataset(source, { interfaces: [] }), comparison: comparison(source, { models, consensusCount: 1, medianGlobalRmsd: 4.5 }) }));
    expect(finding.claim).toContain('No dominant structural group');
    expect(run.findings.some((item) => item.type === 'prediction_outlier')).toBe(false);
  });

  it('15 a partial analyzer failure preserves unaffected Findings', () => {
    const source = result(3, ['pLDDT analyzer unavailable for one prediction.']);
    const run = buildFindingRun(input({ result: source }));
    expect(run.findings.find((item) => item.id === run.primaryFindingId)?.type).toBe('interface_reproducibility');
    expect(run.findings.some((item) => item.type === 'analysis_quality' && item.assessability.state === 'partial')).toBe(true);
  });

  it('16 AI availability cannot change deterministic Finding output', () => {
    const first = buildFindingRun(input());
    const second = buildFindingRun(input());
    expect(second.findings).toEqual(first.findings);
    expect(first.findings.every((item) => item.provenance.wordingSource === 'deterministic_template')).toBe(true);
  });

  it('17 a restored legacy analysis without a cache recomputes safely', () => {
    const candidate = input();
    expect(isFindingRunCurrent(candidate.result, undefined)).toBe(false);
    expect(buildFindingRun(candidate).primaryFindingId).toBeTruthy();
  });

  it('18 a rule-version mismatch invalidates the cached Finding run', () => {
    const candidate = input();
    const stale = { ...buildFindingRun(candidate), ruleVersion: 'finding-rules-v0' };
    expect(isFindingRunCurrent(candidate.result, stale)).toBe(false);
    expect(isFindingRunCurrent(candidate.result, buildFindingRun(candidate))).toBe(true);
  });
});
