import { describe, expect, it } from 'vitest';
import type { AF3Result, Prediction } from '../types/af3';
import { buildAgentAnalysisDataset, buildCompleteAnalysisDataset } from './agentDataset';
import { buildEnsembleAnalysis } from './ensembleAnalysis';
import { buildFindingRun } from './findings';
import { predictionProvenance } from './predictionProvenance';
import {
  buildDeterministicStructuralEnsembleComparison,
  buildStructuralEnsembleComparison,
  predictionCoordinateFingerprint,
} from './structureComparison';

type ModelOptions = {
  shiftB?: [number, number, number];
  rotate?: boolean;
  seed?: string;
  sample?: number;
  iptm?: number;
  rankingScore?: number;
  sidechainShiftX?: number;
  cifOverride?: string;
};

const ANCHOR_A: Array<[number, number, number]> = [
  [0, 0, 0],
  [3, 0, 0],
  [0, 3, 0],
  [0, 0, 3],
];

const ANCHOR_B: Array<[number, number, number]> = [
  [0, 0, 3.5],
  [3, 0, 3.5],
  [0, 3, 3.5],
  [0, 0, 6.5],
];

function buildComplexCif(options: {
  shiftB?: [number, number, number];
  rotate?: boolean;
  sidechainShiftX?: number;
} = {}): string {
  const [dx, dy, dz] = options.shiftB ?? [0, 0, 0];
  const rows: string[] = [];
  let atomId = 1;

  const pushAtom = (
    atomName: string,
    residueName: string,
    chainId: string,
    seqId: number,
    coords: [number, number, number],
  ) => {
    let [x, y, z] = coords;
    if (options.rotate) [x, y, z] = [-y + 12, x - 5, z + 8];
    rows.push(`ATOM ${atomId++} C ${atomName} ${residueName} ${chainId} ${chainId} ${seqId} ${seqId} ${x} ${y} ${z}`);
  };

  ANCHOR_A.forEach((pt, idx) => {
    pushAtom('CA', 'ALA', 'A', idx + 1, pt);
    pushAtom('CB', 'ALA', 'A', idx + 1, [pt[0] + (options.sidechainShiftX ?? 0.5), pt[1] + 0.5, pt[2]]);
  });
  ANCHOR_B.forEach((pt, idx) => {
    pushAtom('CA', 'GLY', 'B', idx + 1, [pt[0] + dx, pt[1] + dy, pt[2] + dz]);
  });

  return [
    'data_duplicate_gate',
    'loop_',
    '_atom_site.group_PDB',
    '_atom_site.id',
    '_atom_site.type_symbol',
    '_atom_site.label_atom_id',
    '_atom_site.label_comp_id',
    '_atom_site.label_asym_id',
    '_atom_site.auth_asym_id',
    '_atom_site.label_seq_id',
    '_atom_site.auth_seq_id',
    '_atom_site.Cartn_x',
    '_atom_site.Cartn_y',
    '_atom_site.Cartn_z',
    ...rows,
    '#',
  ].join('\n');
}

function makePrediction(id: string, options: ModelOptions = {}): Prediction {
  const iptm = options.iptm ?? 0.85;
  const rankingScore = options.rankingScore ?? iptm;
  return {
    id,
    label: id,
    path: `${id}.cif`,
    seed: options.seed ?? id,
    sample: options.sample ?? 0,
    cif: options.cifOverride ?? buildComplexCif(options),
    summary: {
      chainIds: ['A', 'B'],
      chainPairIptm: [[0.9, iptm], [iptm, 0.9]],
      iptm,
      ptm: 0.85,
      rankingScore,
      hasClash: false,
    },
    confidence: {
      tokenChainIds: ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'B'],
      tokenResidues: [
        { tokenIndex: 0, chainId: 'A', residueId: '1', residueNumber: 1 },
        { tokenIndex: 1, chainId: 'A', residueId: '2', residueNumber: 2 },
        { tokenIndex: 2, chainId: 'A', residueId: '3', residueNumber: 3 },
        { tokenIndex: 3, chainId: 'A', residueId: '4', residueNumber: 4 },
        { tokenIndex: 4, chainId: 'B', residueId: '1', residueNumber: 1 },
        { tokenIndex: 5, chainId: 'B', residueId: '2', residueNumber: 2 },
        { tokenIndex: 6, chainId: 'B', residueId: '3', residueNumber: 3 },
        { tokenIndex: 7, chainId: 'B', residueId: '4', residueNumber: 4 },
      ],
    },
  };
}

function makeResult(predictions: Prediction[]): AF3Result {
  return {
    jobName: 'duplicate-gate-boundary',
    sourceName: 'unit-test',
    predictions,
    chains: [
      { id: 'A', label: 'A', kind: 'protein', color: '#2563eb' },
      { id: 'B', label: 'B', kind: 'protein', color: '#dc2626' },
    ],
    notices: [],
  };
}

function evaluateFindings(result: AF3Result) {
  const comparison = buildDeterministicStructuralEnsembleComparison(result, ['A', 'B'], { includeTransformedCif: false });
  const reference = result.predictions.find((item) => item.id === comparison.referencePredictionId) ?? result.predictions[0];
  const dataset = buildCompleteAnalysisDataset(result, reference);
  const run = buildFindingRun({ result, dataset, comparison, uncertainRegions: [], generatedAt: '2026-11-27T00:00:00.000Z' });
  return { comparison, dataset, run };
}

describe('duplicate coordinate gate boundary conditions', () => {
  it('enforces the 0.001 Å backbone fingerprint precision boundary (0.0004 Å blocked vs 0.002 Å distinct)', () => {
    const base = makePrediction('seed-1');
    const subThreshold = makePrediction('seed-2', { shiftB: [0.0004, 0, 0] });
    expect(predictionCoordinateFingerprint(base, ['A', 'B']))
      .toBe(predictionCoordinateFingerprint(subThreshold, ['A', 'B']));

    const blocked = evaluateFindings(makeResult([base, subThreshold]));
    expect(blocked.dataset.independentCoordinateSetCount).toBe(1);
    expect(blocked.dataset.consensusInterfaces[0]).toMatchObject({
      reproducibilityAssessable: false,
      similarContactCount: null,
      medianContactJaccard: null,
    });
    expect(blocked.comparison.assessable).toBe(false);
    expect(blocked.comparison.consensusCount).toBe(0);
    expect(blocked.run.findings[0]).toMatchObject({
      type: 'analysis_quality',
      status: 'quality_warning',
      assessability: { state: 'blocked', independentCoordinateSetCount: 1 },
    });

    const aboveThreshold = makePrediction('seed-3', { shiftB: [0.002, 0, 0] });
    expect(predictionCoordinateFingerprint(base, ['A', 'B']))
      .not.toBe(predictionCoordinateFingerprint(aboveThreshold, ['A', 'B']));

    const unlocked = evaluateFindings(makeResult([base, aboveThreshold]));
    expect(unlocked.dataset.independentCoordinateSetCount).toBe(2);
    expect(unlocked.dataset.consensusInterfaces[0]).toMatchObject({
      reproducibilityAssessable: true,
      similarContactCount: 2,
      medianContactJaccard: 1,
    });
    expect(unlocked.comparison.assessable).toBe(true);
    expect(unlocked.run.findings[0].type).toBe('interface_reproducibility');
    expect(unlocked.run.findings[0].status).toBe('supported');
  });

  it('does not let different seeds, ranking scores, ipTM, or sidechain-only shifts bypass the duplicate gate', () => {
    const first = makePrediction('seed-a', { seed: '101', sample: 0, iptm: 0.91, rankingScore: 0.92, sidechainShiftX: 0.5 });
    const second = makePrediction('seed-b', { seed: '202', sample: 4, iptm: 0.72, rankingScore: 0.74, sidechainShiftX: 1.4 });
    const { dataset, comparison, run } = evaluateFindings(makeResult([first, second]));

    expect(dataset.independentCoordinateSetCount).toBe(1);
    expect(dataset.consensusInterfaces[0].reproducibilityAssessable).toBe(false);
    expect(dataset.consensusInterfaces[0].similarContactCount).toBeNull();
    expect(comparison.assessable).toBe(false);
    expect(run.findings[0]).toMatchObject({
      type: 'analysis_quality',
      status: 'quality_warning',
    });
    expect(run.findings[0].claim).toContain('identical coordinates');
  });

  it('allows mixed ensembles (2 identical + 1 distinct) while preserving repeated-coordinate warnings and provenance groups', () => {
    const copy1 = makePrediction('copy-1', { seed: '1', sample: 0 });
    const copy2 = makePrediction('copy-2', { seed: '1', sample: 0 });
    const distinct = makePrediction('distinct-3', { seed: '2', sample: 0, shiftB: [0.4, 0, 0] });
    const result = makeResult([copy1, copy2, distinct]);

    const dataset = buildAgentAnalysisDataset(result, copy1, null);
    expect(dataset.predictionCount).toBe(3);
    expect(dataset.independentCoordinateSetCount).toBe(2);
    expect(dataset.consensusInterfaces[0].reproducibilityAssessable).toBe(true);

    const ensemble = buildEnsembleAnalysis(result, copy1, { kind: 'global' }, ['A', 'B']);
    expect(ensemble.comparison.assessable).toBe(true);
    expect(ensemble.facts.distinctCoordinatePredictionCount).toBe(2);
    expect(ensemble.comparison.reason).toContain('Repeated coordinates are included in descriptive counts');

    const provenance = predictionProvenance(result);
    expect(provenance.duplicateOutputGroups).toEqual([['copy-1', 'copy-2']]);
  });

  it('blocks safely when zero valid backbone coordinates exist (empty or HETATM-only CIFs)', () => {
    const hetatmOnly = [
      'data_hetatm_only',
      'loop_',
      '_atom_site.group_PDB',
      '_atom_site.id',
      '_atom_site.type_symbol',
      '_atom_site.label_atom_id',
      '_atom_site.label_comp_id',
      '_atom_site.label_asym_id',
      '_atom_site.label_seq_id',
      '_atom_site.Cartn_x',
      '_atom_site.Cartn_y',
      '_atom_site.Cartn_z',
      'HETATM 1 C C1 LIG A 1 0.0 0.0 0.0',
      '#',
    ].join('\n');
    const empty1 = makePrediction('empty-1', { cifOverride: '' });
    const empty2 = makePrediction('empty-2', { cifOverride: hetatmOnly });
    const result = makeResult([empty1, empty2]);

    expect(predictionCoordinateFingerprint(empty1, ['A', 'B'])).toBe('');
    expect(predictionCoordinateFingerprint(empty2, ['A', 'B'])).toBe('');

    const { dataset, comparison, run } = evaluateFindings(result);
    expect(dataset.independentCoordinateSetCount).toBe(0);
    expect(dataset.consensusInterfaces[0]).toMatchObject({
      reproducibilityAssessable: false,
      similarContactCount: null,
      medianContactJaccard: null,
    });
    expect(comparison.assessable).toBe(false);
    expect(comparison.consensusCount).toBe(0);
    expect(comparison.medianGlobalRmsd).toBeNull();
    expect(run.findings[0]).toMatchObject({
      type: 'analysis_quality',
      status: 'quality_warning',
      assessability: { state: 'blocked', independentCoordinateSetCount: 0 },
    });
  });

  it('keeps interface reproducibility unassessable when distinct coordinate models have zero heavy-atom contacts', () => {
    const far1 = makePrediction('far-1', { shiftB: [25, 0, 0] });
    const far2 = makePrediction('far-2', { shiftB: [30, 0, 0] });
    const { dataset, run } = evaluateFindings(makeResult([far1, far2]));

    expect(dataset.independentCoordinateSetCount).toBe(2);
    expect(dataset.consensusInterfaces[0]).toMatchObject({
      reproducibilityAssessable: false,
      similarContactCount: null,
      medianContactJaccard: null,
      activeContactRanges: [],
    });
    const interfaceFinding = run.findings.find((item) => item.type === 'interface_reproducibility');
    expect(interfaceFinding?.status).toBe('insufficient_data');
    expect(interfaceFinding?.claim).toContain('No heavy-atom contacts were observed');
  });

  it('documents Cartesian coordinate-identity semantics for rigid-body rotated copies (RMSD ~ 0, distinct raw xyz)', () => {
    const original = makePrediction('orig');
    const rotated = makePrediction('rot', { rotate: true });
    const result = makeResult([original, rotated]);

    const dataset = buildAgentAnalysisDataset(result, original, null);
    expect(dataset.coverage?.coordinateIdentity).toBe('backbone-labels-xyz-0.001A; not seed independence');
    expect(dataset.independentCoordinateSetCount).toBe(2);

    const comparison = buildStructuralEnsembleComparison(result, original, ['A', 'B'], { includeTransformedCif: false });
    expect(comparison.assessable).toBe(true);
    expect(comparison.medianGlobalRmsd).toBeCloseTo(0, 8);
  });
});
