import {describe,it,expect} from 'vitest';
import {buildStructureIndex} from './structureIndex';
import {referenceContactRows,selectedContactLink} from './contactInspection';
import {createSelectionSet} from './structureSelection';
const cif=`data_fixture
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
ATOM 1 C CA ALA A X 1 31 A 0 0 0
ATOM 2 C CA GLY B Y 1 72 . 3 0 0
ATOM 3 C CA SER B Y 2 73 . 30 0 0
#`;
describe('reference contact inspection',()=>{
 it('resolves the contact parser numbering to exact residue names and author IDs',()=>{
  const index=buildStructureIndex({predictionId:'p',cif});
  const view=referenceContactRows(index,cif,['A','B'],{X:'Partner X',Y:'Partner Y'});
  expect(view.total).toBe(1);expect(view.rows).toHaveLength(1);expect(view.rows[0].label).toBe('Partner X · Chain X · ALA 31A ↔ Partner Y · Chain Y · GLY 72');
  expect(selectedContactLink(index,createSelectionSet(view.rows[0].targets))?.distance).toBe(3);
 });
 it('also maps contacts when the author chain namespace is selected',()=>{
  const index=buildStructureIndex({predictionId:'p',cif});
  const view=referenceContactRows(index,cif,['X','Y'],{});expect(view.rows[0].id).toBe('31A|72');expect(view.rows).toHaveLength(1);
 });
 it('does not create links for another prediction or a non-contacting pair',()=>{
  const index=buildStructureIndex({predictionId:'p',cif});const targets=referenceContactRows(index,cif,['A','B'],{}).rows[0].targets;
  expect(selectedContactLink(index,createSelectionSet(targets.map(t=>({...t,predictionId:'other'}))))).toBeUndefined();
  const far=[...index.residues.values()].find(r=>r.residueName==='SER')!;
  expect(selectedContactLink(index,createSelectionSet([targets[0],{kind:'residue',predictionId:'p',residueKey:far.residueKey}]))).toBeUndefined();
 });
 it('separates missing data from a valid zero-contact interface',()=>{
  const index=buildStructureIndex({predictionId:'p',cif});expect(referenceContactRows(index,cif,['A','Z'],{}).available).toBe(false);
  const distant=cif.replace('3 0 0','13 0 0');expect(referenceContactRows(buildStructureIndex({predictionId:'p',cif:distant}),distant,['A','B'],{})).toMatchObject({available:true,total:0,rows:[]});
 });
});
