import { expect, it } from 'vitest';
import { compareOne } from '../../src/lib/structureComparison';
import { captureAlignmentSelection } from '../../src/lib/ensembleAnalysis';
import { buildStructureIndex } from '../../src/lib/structureIndex';
import { parseCifTokens } from '../../src/lib/af3Parser';
import { createSelectionSet, chainTargetFromId } from '../../src/lib/structureSelection';
import type { Prediction } from '../../src/types/af3';
const headers=['data_contacts','loop_',...['group_PDB','id','type_symbol','label_atom_id','label_comp_id','label_asym_id','auth_asym_id','label_seq_id','auth_seq_id','Cartn_x','Cartn_y','Cartn_z'].map(value=>`_atom_site.${value}`)];
const rows=['ATOM 1 C CA ALA A A 1 1 0 0 0','ATOM 2 C CA ALA A A 2 2 10 0 0','ATOM 3 C CA ALA A A 3 3 0 10 0','ATOM 4 C CA ALA A A 4 4 0 0 10','ATOM 5 C CA ALA B B 1 1 3 0 0','ATOM 6 C CA ALA B B 2 2 10 3 0','ATOM 7 C CA ALA B B 3 3 0 13 0','ATOM 8 C CA ALA B B 4 4 0 0 13'];
const prediction=(id:string,atoms:string[]):Prediction=>({id,label:id,path:id,cif:[...headers,...atoms,'#'].join('\n'),summary:{}});
it('F12: missing residues are excluded from the contact overlap denominator',()=>{
  const reference=prediction('ref',rows), moving=prediction('partial',[...rows.slice(0,3),rows[4]]);
  const comparison=compareOne(reference,moving,['A','B'],[],['A','B'],false,{correspondence:{assessable:true,ambiguous:false,reason:'Declared identical chains',candidateCount:1,matchedResidues:4,mapping:[{referenceChainId:'A',movingChainId:'A'},{referenceChainId:'B',movingChainId:'B'}]}});
  expect(comparison.globalRmsd).toBeCloseTo(0);
  expect(comparison.contactJaccard).toBe(1);
});
it('F11: an anchor keeps every selected backbone residue despite overlapping numbering aliases',()=>{
  const reference=prediction('ref',rows.slice(0,4).map((row,index)=>row.replace(` A A ${index+1} ${index+1} `,` A A ${index+1} ${index+2} `)));
  const index=buildStructureIndex({predictionId:reference.id,cif:reference.cif,tokenResidues:parseCifTokens(reference.cif,['A']).residues});
  const selection=createSelectionSet([chainTargetFromId(index,'A')!]);
  expect(captureAlignmentSelection(index,selection,reference,['A'])).toMatchObject({residueKeys:['A:1','A:2','A:3','A:4']});
});
