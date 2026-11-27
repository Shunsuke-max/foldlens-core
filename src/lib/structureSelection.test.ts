import { describe, expect, it } from 'vitest';
import type { SelectionTarget } from '../types/structure';
import { buildStructureIndex } from './structureIndex';
import {
  atomTargetFromKey,
  chainTargetFromId,
  createSelectionSet,
  formatStructureSelection,
  ligandInstanceTargets,
  paeSelectionForChainPair,
  sanitizeSelectionSet,
  selectionReducer,
  selectionSetFromPae,
  selectionSetFromResidueRanges,
  selectionToPaeSelection,
  selectionToTokenIndices,
  selectionToViewerSelector,
  targetFromClickedAtom,
  targetFromResidueKeys,
} from './structureSelection';

const cif = [
  'data_selection', 'loop_', '_atom_site.group_PDB', '_atom_site.id', '_atom_site.type_symbol',
  '_atom_site.label_atom_id', '_atom_site.label_comp_id', '_atom_site.label_asym_id', '_atom_site.auth_asym_id',
  '_atom_site.label_seq_id', '_atom_site.auth_seq_id', '_atom_site.Cartn_x', '_atom_site.Cartn_y', '_atom_site.Cartn_z',
  'ATOM 1 C CA ALA A Q 1 10 0 0 0',
  'ATOM 2 C CA GLY A Q 2 11 1 0 0',
  'ATOM 3 C CA SER A Q 3 12 2 0 0',
  '#',
].join('\n');

const tokens = [
  { tokenIndex: 0, chainId: 'Q', residueId: '10', residueNumber: 10, residueName: 'ALA' },
  { tokenIndex: 1, chainId: 'Q', residueId: '11', residueNumber: 11, residueName: 'GLY' },
  { tokenIndex: 2, chainId: 'Q', residueId: '12', residueNumber: 12, residueName: 'SER' },
];

describe('Selection foundation', () => {
  const index = buildStructureIndex({ predictionId: 'prediction-1', cif, preferredChainIds: ['Q'], tokenResidues: tokens });

  it('deduplicates, adds, removes, and renames targets through the reducer', () => {
    const residueKey = [...index.residues.keys()][0];
    const target: SelectionTarget = { kind: 'residue', predictionId: index.predictionId, residueKey };
    const initial = createSelectionSet([target, target], 'Initial', 'selection-fixed');
    expect(initial.targets).toHaveLength(1);
    const renamed = selectionReducer(initial, { type: 'rename', name: 'Active site' });
    expect(renamed?.name).toBe('Active site');
    expect(selectionReducer(renamed, { type: 'remove', targets: [target] })).toBeNull();
    expect(selectionReducer(null, { type: 'add', targets: [target] })?.targets).toEqual([target]);
  });

  it('resolves residue ranges to the viewer and PAE in both directions', () => {
    const selection = selectionSetFromResidueRanges(index, [{ chainId: 'Q', start: 10, end: 11 }], 'Range')!;
    expect(selectionToTokenIndices(index, selection)).toEqual([0, 1]);
    expect(selectionToPaeSelection(index, selection)).toEqual({ xStart: 0, xEnd: 1, yStart: 0, yEnd: 1 });
    expect(selectionToViewerSelector(index, selection)).toEqual({ model: 0, serial: [0, 1] });
    expect(formatStructureSelection(index, selection)).toBe('Q:10–11');

    const fromPae = selectionSetFromPae(index, { xStart: 0, xEnd: 0, yStart: 2, yEnd: 2 })!;
    expect(selectionToTokenIndices(index, fromPae)).toEqual([0, 2]);
    expect(fromPae.targets).toHaveLength(2);
  });

  it('round-trips non-contiguous residues without selecting the gap', () => {
    const selected = selectionSetFromResidueRanges(index, [{ chainId: 'Q', start: 10, end: 10 }, { chainId: 'Q', start: 12, end: 12 }])!;
    const pae = selectionToPaeSelection(index, selected);
    expect(pae).toMatchObject({ xIndices: [0, 2], yIndices: [0, 2] });
    expect(selectionToTokenIndices(index, selectionSetFromPae(index, pae))).toEqual([0, 2]);
  });

  it('turns a clicked viewer atom into a canonical residue target and filters stale references', () => {
    const target = targetFromClickedAtom(index, { chain: 'Q', resi: 11, atom: 'CA', serial: 2 });
    expect(target?.kind).toBe('residue');
    const selection = createSelectionSet([target!]);
    expect(sanitizeSelectionSet(index, selection)?.targets).toEqual([target]);
    const stale = createSelectionSet([{ kind: 'residue', predictionId: 'prediction-1', residueKey: 'missing' }]);
    expect(sanitizeSelectionSet(index, stale)).toBeNull();
  });

  it('resolves logical chain controls and a directional chain-pair PAE rectangle', () => {
    const secondChainCif = cif.replace('#', 'ATOM 4 C CA THR B R 1 20 3 0 0\n#');
    const pairIndex = buildStructureIndex({
      predictionId: 'prediction-1',
      cif: secondChainCif,
      preferredChainIds: ['Q', 'R'],
      chains: [
        { id: 'Q', label: 'Chain Q', kind: 'protein', color: '#fff' },
        { id: 'R', label: 'Chain R', kind: 'protein', color: '#fff' },
      ],
      tokenResidues: [...tokens, { tokenIndex: 3, chainId: 'R', residueId: '20', residueNumber: 20, residueName: 'THR' }],
    });
    const first = chainTargetFromId(pairIndex, 'Q');
    const second = chainTargetFromId(pairIndex, 'R');
    expect(first).toMatchObject({ kind: 'chain' });
    expect(second).toMatchObject({ kind: 'chain' });
    if (first?.kind !== 'chain' || second?.kind !== 'chain') throw new Error('Expected chain targets');
    expect(paeSelectionForChainPair(pairIndex, first.chainKey, second.chainKey)).toEqual({
      xStart: 0, xEnd: 2, yStart: 3, yEnd: 3,
    });
    expect(ligandInstanceTargets(pairIndex, 'missing')).toEqual([]);
  });

  it('keeps insertion-coded residues distinct in viewer and atom selections', () => {
    const insertionCif = [
      'data_insertions', 'loop_', '_atom_site.group_PDB', '_atom_site.id', '_atom_site.type_symbol',
      '_atom_site.label_atom_id', '_atom_site.label_comp_id', '_atom_site.label_asym_id', '_atom_site.auth_asym_id',
      '_atom_site.label_seq_id', '_atom_site.auth_seq_id', '_atom_site.pdbx_PDB_ins_code',
      '_atom_site.Cartn_x', '_atom_site.Cartn_y', '_atom_site.Cartn_z',
      'ATOM 1 C CA GLY A Q 1 10 ? 0 0 0',
      'ATOM 2 C CA SER A Q 2 10 A 1 0 0',
      '#',
    ].join('\n');
    const insertionIndex = buildStructureIndex({ predictionId: 'prediction-1', cif: insertionCif, preferredChainIds: ['Q'] });
    const residueKeys = [...insertionIndex.residues.keys()];
    const insertedTarget = targetFromResidueKeys(insertionIndex, residueKeys[1]);
    expect(selectionToViewerSelector(insertionIndex, createSelectionSet([insertedTarget!]))).toEqual({ model: 0, serial: [1] });
    expect(formatStructureSelection(insertionIndex, createSelectionSet([insertedTarget!]))).toBe('Q:10A');

    const atomKey = insertionIndex.residueAtoms.get(residueKeys[1])![0];
    const atomTarget = atomTargetFromKey(insertionIndex, atomKey)!;
    expect(selectionToViewerSelector(insertionIndex, createSelectionSet([atomTarget]))).toEqual({ model: 0, serial: [1] });
    expect(targetFromClickedAtom(insertionIndex, { chain: 'Q', resi: 10, icode: 'A', atom: 'CA', serial: 2 }, 'atom')).toEqual(atomTarget);
  });
});
