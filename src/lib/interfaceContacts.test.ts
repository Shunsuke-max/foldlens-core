import { describe, expect, it } from 'vitest';
import type { AF3Result, Prediction } from '../types/af3';
import { buildAgentAnalysisDataset } from './agentDataset';
import { AgentAnalysisDatasetSchema } from './analysisSchema';
import { demoResult } from './demo';
import { analyzeInterfaceContacts, contactJaccard } from './interfaceContacts';

function tinyCif(chainBX: number) {
  return `data_contacts_${chainBX}
loop_
_atom_site.group_PDB
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_asym_id
_atom_site.auth_asym_id
_atom_site.label_seq_id
_atom_site.auth_seq_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
ATOM C CA A A 1 1 0.0 0.0 0.0
ATOM C CA A A 2 2 0.0 4.0 0.0
ATOM C CA B B 5 5 ${chainBX} 0.0 0.0
ATOM C CA B B 6 6 ${chainBX} 4.0 0.0
#`;
}

function prediction(id: string, cif: string, iptm: number): Prediction {
  return {
    id,
    label: id,
    path: `${id}.cif`,
    cif,
    seed: id,
    summary: {
      chainIds: ['A', 'B'],
      chainPairIptm: [[0.9, iptm], [iptm, 0.9]],
      iptm,
      ptm: 0.8,
      rankingScore: iptm,
      hasClash: false,
    },
    confidence: {
      tokenChainIds: ['A', 'A', 'B', 'B'],
      tokenResidues: [
        { tokenIndex: 0, chainId: 'A', residueId: '1', residueNumber: 1 },
        { tokenIndex: 1, chainId: 'A', residueId: '2', residueNumber: 2 },
        { tokenIndex: 2, chainId: 'B', residueId: '5', residueNumber: 5 },
        { tokenIndex: 3, chainId: 'B', residueId: '6', residueNumber: 6 },
      ],
    },
  };
}

describe('deterministic interface contacts', () => {
  it('finds residue contacts without exposing coordinates in the result', () => {
    const analysis = analyzeInterfaceContacts(tinyCif(3), [['A', 'B']]).get('A\u0000B');

    expect(analysis).toMatchObject({
      contactCount: 4,
      contactingResidueCountA: 2,
      contactingResidueCountB: 2,
      residueRanges: [
        { chainId: 'A', start: 1, end: 2 },
        { chainId: 'B', start: 5, end: 6 },
      ],
    });
    expect(analysis).not.toHaveProperty('atoms');
  });

  it('compares contact signatures with a bounded Jaccard score', () => {
    expect(contactJaccard(['1|5', '2|6'], ['1|5', '2|6'])).toBe(1);
    expect(contactJaccard(['1|5', '2|6'], ['1|5', '9|9'])).toBeCloseTo(1 / 3);
    expect(contactJaccard([], ['1|5'])).toBe(0);
  });

  it('builds consensus only from independent coordinate models', () => {
    const predictions = [
      prediction('seed-1', tinyCif(3), 0.8),
      prediction('seed-2', tinyCif(3.2), 0.75),
      prediction('seed-3', tinyCif(20), 0.4),
    ];
    const result: AF3Result = {
      jobName: 'contact-test',
      sourceName: 'test',
      predictions,
      chains: [
        { id: 'A', label: 'A', kind: 'protein', color: '#fff' },
        { id: 'B', label: 'B', kind: 'protein', color: '#000' },
      ],
      notices: [],
    };

    const dataset = buildAgentAnalysisDataset(result, predictions[0], null);
    expect(dataset.independentCoordinateSetCount).toBe(3);
    expect(dataset.consensusInterfaces[0]).toMatchObject({
      chainA: 'A',
      chainB: 'B',
      confidenceEvaluatedCount: 3,
      confidenceSupportedCount: 2,
      contactComparableCount: 3,
      similarContactCount: 2,
      medianContactJaccard: 0.5,
      reproducibilityAssessable: true,
    });

    const duplicated = buildAgentAnalysisDataset(
      { ...result, predictions: predictions.slice(0, 2).map((item) => ({ ...item, cif: tinyCif(3) })) },
      predictions[0],
      null,
    );
    expect(duplicated.consensusInterfaces[0].reproducibilityAssessable).toBe(false);
    expect(duplicated.consensusInterfaces[0].similarContactCount).toBeNull();
  });

  it('keeps the derived agent dataset schema-valid and below the API body limit for the sample job', () => {
    const dataset = buildAgentAnalysisDataset(demoResult, demoResult.predictions[0], null);

    expect(AgentAnalysisDatasetSchema.safeParse(dataset).success).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(dataset)).byteLength).toBeLessThan(64 * 1024);
    expect(JSON.stringify(dataset)).not.toContain('_atom_site.');
  });
});
