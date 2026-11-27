import { describe, expect, it } from 'vitest';
import { buildStructureIndex } from './structureIndex';
import { residueIdentity, viewerResidueKey } from './residueIdentity';
import { assignProteinNames } from './proteinNames';
import type { StructuralEnsembleComparison } from './structureComparison';

const cif = `data_test
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.auth_asym_id
_atom_site.label_seq_id
_atom_site.auth_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
ATOM 1 C CA LYS A X 1 31 A 0 0 0
ATOM 2 C CA GLU A X 2 31 B 1 0 0
#`;
describe('residue identity labels', () => {
  it('uses input auth numbering and insertion codes without guessing full-length numbering', () => {
    const index = buildStructureIndex({ predictionId: 'p', cif, chains: [] });
    const key = viewerResidueKey(index, { chain: 'X', resi: 31, icode: 'A', atom: 'CA', serial: 0 })!;
    expect(residueIdentity(index, key, { X: 'VAMP721' }, 'Model 2')).toBe('VAMP721 · Chain X · LYS 31A · Model 2');
    expect(residueIdentity(index, key, {}, 'Model 2')).toContain('Protein name not set');
    expect(viewerResidueKey(index, { chain: 'X', resi: 31, atom: 'CA' })).toBeUndefined();
  });
  it('propagates confirmed names through swapped chains but not ambiguous correspondence', () => {
    const comparison = { models: [
      { predictionId: 'ref' },
      { predictionId: 'swapped', chainCorrespondence: { assessable: true, ambiguous: false, mapping: [{ referenceChainId: 'A', movingChainId: 'B' }] } },
      { predictionId: 'ambiguous', chainCorrespondence: { assessable: true, ambiguous: true, mapping: [{ referenceChainId: 'A', movingChainId: 'A' }] } },
    ] } as StructuralEnsembleComparison;
    expect(assignProteinNames({}, 'ref', { A: 'VAMP721' }, comparison)).toEqual({ ref: { A: 'VAMP721' }, swapped: { B: 'VAMP721' } });
  });
});
