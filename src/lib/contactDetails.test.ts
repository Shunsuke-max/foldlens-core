import { expect, it } from 'vitest';
import type { AF3Result, Prediction } from '../types/af3';
import { buildEnsembleAnalysis } from './ensembleAnalysis';
import { inspectContactDetails, nearContactCutoff } from './contactDetails';
import { captureViewEvidence, validViewEvidence } from './savedViews';
import { buildEnsembleTsv } from './ensembleTables';

function model(id: string, distance: number, missing = false, swapped = false): Prediction {
  const points = [[0,0,0],[3,0,0],[0,3,0],[0,0,3]];
  const chain = (c: string) => swapped ? c === 'A' ? 'B' : 'A' : c;
  const rows = ['A','B'].flatMap(c => points.flatMap(([x,y,z], i) => missing && c === 'B' && i === 0 ? [] : [`ATOM C CA ${c === 'A' ? 'ALA' : 'GLY'} ${chain(c)} ${i+1} ${x} ${y} ${z+(c==='B'?distance:0)} .`]));
  // Exclude hydrogen, secondary alternate and HETATM even if much closer.
  rows.push(`ATOM H H GLY ${chain('B')} 1 0 0 0.1 .`, `ATOM C CB GLY ${chain('B')} 1 0 0 0.2 B`, `HETATM C C1 LIG ${chain('B')} 1 0 0 0.3 .`);
  const tokens = ['A','B'].flatMap((c,ci) => points.map((_,i) => ({chainId:chain(c),residueId:String(i+1),tokenIndex:ci*4+i})));
  return {id,label:id,path:id,cif:`data_test\nloop_\n_atom_site.group_PDB\n_atom_site.type_symbol\n_atom_site.label_atom_id\n_atom_site.label_comp_id\n_atom_site.label_asym_id\n_atom_site.label_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.label_alt_id\n${rows.join('\n')}\n#`,summary:{},confidence:{tokenResidues:tokens,tokenPlddts:[91,90,90,90,72,70,70,70],pae:tokens.map((_,i)=>tokens.map((_,j)=>i===0&&j===4?2:i===4&&j===0?17:0))}};
}
function fixture() {
  const result: AF3Result = {jobName:'test',sourceName:'test',notices:[],chains:['A','B'].map(id=>({id,label:id,kind:'protein',color:'#fff'})),predictions:[model('present',4.9),model('near',5.1),model('far',20,false,true),model('missing',4.9,true)]};
  const ensemble = buildEnsembleAnalysis(result,result.predictions[0],{kind:'chain',chainId:'A'},['A','B']);
  const contact = ensemble.contacts.find(c=>c.residueA==='1'&&c.residueB==='1')!;
  return {result,ensemble,contact};
}
it('measures the same polymer heavy atoms for present, near, far, swapped chains and missing residues',()=>{
  const {result,ensemble,contact}=fixture();
  const detailed=inspectContactDetails(result,ensemble,contact);
  expect(detailed.models.map(m=>m.state)).toEqual(['present','absent','absent','unassessable']);
  expect(detailed.models.map(m=>m.detail?.distance)).toEqual([4.9,5.1,20,null]);
  expect(detailed.models[2].detail?.mappedResidues).toEqual(['B:1','A:1']);
  expect(detailed.models[0].detail).toMatchObject({paeBOnA:2,paeAOnB:17,plddtA:91,plddtB:72});
  expect(detailed.models[2].detail).toMatchObject({paeBOnA:2,paeAOnB:17});
  expect(detailed.models.map(m=>nearContactCutoff(m.detail?.distance))).toEqual([true,true,false,false]);
  expect(contact.models[0].detail).toBeUndefined();
});
it('does not fabricate confidence from token order or ambiguous token identity',()=>{
  const {result,ensemble,contact}=fixture();
  result.predictions[0].confidence!.tokenResidues=undefined;
  result.predictions[1].confidence!.tokenResidues!.push({chainId:'A',residueId:'1',tokenIndex:8});
  const detailed=inspectContactDetails(result,ensemble,contact);
  expect(detailed.models[0].detail).toMatchObject({distance:4.9,paeBOnA:null,paeAOnB:null,plddtA:null,plddtB:null});
  expect(detailed.models[1].detail).toMatchObject({distance:5.1,paeBOnA:null,plddtA:null,plddtB:72});
});
it('keeps distances independent of a failed fit and suppresses ambiguous correspondence',()=>{
  const {result}=fixture();
  const ensemble=buildEnsembleAnalysis(result,result.predictions[0],{kind:'selection',predictionId:'present',residueKeys:['A:1']},['A','B']);
  const contact=ensemble.contacts.find(c=>c.residueA==='1'&&c.residueB==='1')!;
  expect(ensemble.comparison.models[0].transform).toBeUndefined();
  ensemble.comparison.models[2].chainCorrespondence!.ambiguous=true;
  const detailed=inspectContactDetails(result,ensemble,contact);
  expect(detailed.models[0].detail?.distance).toBe(4.9);
  expect(detailed.models[2].detail?.distance).toBeNull();
});
it('persists details with selected evidence and exports complete distance/confidence columns',()=>{
  const {result,ensemble}=fixture();
  const evidence=captureViewEvidence(ensemble,['A:1','B:1'],'pair',result);
  expect(evidence.contacts[0].models[1].detail?.distance).toBe(5.1);
  const ids=new Set(result.predictions.map(p=>p.id));
  expect(validViewEvidence(JSON.parse(JSON.stringify(evidence)),ids)).toBe(true);
  const table=buildEnsembleTsv('contacts',ensemble,result).trimEnd().split('\n').map(s=>s.split('\t'));
  const row=table.find(r=>r[5]==='A'&&r[6]==='1'&&r[8]==='1'&&r[11]==='near')!;
  expect(row[table[0].indexOf('distance_angstrom')]).toBe('5.1');
  expect(row[table[0].indexOf('pae_1_on_2_angstrom')]).toBe('17');
  evidence.contacts[0].models[0].detail!.plddtA=101;
  expect(validViewEvidence(evidence,ids)).toBe(false);
});
it('keeps insertion-code residues distinct and rejects nearby bare-number confidence tokens',()=>{
  const {result}=fixture();
  for(const p of result.predictions) {
    p.cif=p.cif.replace('_atom_site.label_alt_id\n','_atom_site.label_alt_id\n_atom_site.pdbx_PDB_ins_code\n').replace(/^(ATOM|HETATM) .+$/gm,row=>row+(row.split(' ')[5]==='1'?' A':' .'));
    p.confidence!.tokenResidues=p.confidence!.tokenResidues!.map(t=>({...t,residueId:t.residueId==='1'?'1A':t.residueId}));
  }
  // The second model has confidence for residue 1, not for coordinate residue 1A.
  result.predictions[1].confidence!.tokenResidues=result.predictions[1].confidence!.tokenResidues!.map(t=>({...t,residueId:t.residueId==='1A'?'1':t.residueId}));
  const ensemble=buildEnsembleAnalysis(result,result.predictions[0],{kind:'chain',chainId:'A'},['A','B']);
  const contact=ensemble.contacts.find(c=>c.residueA==='1A'&&c.residueB==='1A')!;
  const detailed=inspectContactDetails(result,ensemble,contact);
  expect(detailed.models[0].detail).toMatchObject({distance:4.9,paeBOnA:2,paeAOnB:17});
  expect(detailed.models[1].detail).toMatchObject({distance:5.1,paeBOnA:null,plddtA:null});
});
