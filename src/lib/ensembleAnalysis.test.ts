import { describe, expect, it } from 'vitest';
import type { AF3Result, Prediction } from '../types/af3';
import { buildEnsembleAnalysis, captureAlignmentSelection, ensembleResidueTargets, remapAlignmentAnchor, remapEnsembleInterface } from './ensembleAnalysis';
import { buildStructureIndex } from './structureIndex';
import { createSelectionSet } from './structureSelection';

const anchor = [[0,0,0],[3,0,0],[0,3,0],[0,0,3]];
function model(id: string, shift = 0, options: { missingChain?: boolean; missingResidue?: boolean; rotate?: boolean; invalid?: boolean } = {}): Prediction {
  const rows = ['A','B'].flatMap(chain => options.missingChain && chain === 'B' ? [] : anchor.flatMap((point,i) => {
    if (options.missingResidue && chain === 'B' && i === 0) return [];
    let [x,y,z] = point;
    if (chain === 'B') { x+=shift; z+=3; }
    if (options.rotate) [x,y,z] = [-y+10,x-7,z+9];
    return `ATOM ${chain}${i} C CA ${chain === 'A' ? 'ALA' : 'GLY'} ${chain} ${i+1} ${x} ${y} ${options.invalid ? '?' : z}`;
  }));
  return { id,label:id,path:id+'.cif',summary:{},cif:`data_synthetic\nloop_\n_atom_site.group_PDB\n_atom_site.id\n_atom_site.type_symbol\n_atom_site.label_atom_id\n_atom_site.label_comp_id\n_atom_site.label_asym_id\n_atom_site.label_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n${rows.join('\n')}\n#` };
}
function result(predictions: Prediction[]): AF3Result {
  return {jobName:'Synthetic numerical fixture',sourceName:'unit-test',predictions,chains:[{id:'A',label:'A',kind:'protein',color:'#fff'},{id:'B',label:'B',kind:'protein',color:'#aaa'}],notices:[]};
}
const chainAnchor = {kind:'chain' as const,chainId:'A'};
describe('ensemble analysis: scientific definitions', () => {
  it('fits rotation + translation without changing internal distances', () => {
    const r=result([model('one'),model('two',0,{rotate:true})]);
    const e=buildEnsembleAnalysis(r,r.predictions[0]);
    expect(e.pairwise[0].globalRmsd).toBeCloseTo(0,8);
    expect(e.variability.every(v => v.variability! < 1e-8)).toBe(true);
  });
  it('separates anchor fit from global/interface evaluation when only the partner moves', () => {
    const r=result([model('one'),model('two',8)]);
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']);
    expect(e.pairwise[0].anchorRmsd).toBeCloseTo(0,8);
    expect(e.pairwise[0].globalRmsd).toBeCloseTo(8/Math.sqrt(2),8);
    expect(e.pairwise[0].interfaceRmsd).toBeGreaterThan(0);
    expect(e.variability.find(v=>v.key==='B:1')?.variability).toBeCloseTo(4,8);
    expect(e.variability.find(v=>v.key==='A:1')?.variability).toBeCloseTo(0,8);
  });
  it('describes identical predictions as zero variability and 5/5 contacts without independent-evidence claims', () => {
    const r=result(Array.from({length:5},(_,i)=>model(String(i))));
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']);
    expect(e.variability.every(v=>v.variability!<1e-9 && v.modelCount===5)).toBe(true);
    expect(e.contacts.find(c=>c.residueA==='1'&&c.residueB==='1')).toMatchObject({observedCount:5,assessableModelCount:5,fraction:1});
    expect(e.facts.distinctCoordinatePredictionCount).toBe(1);
    expect(e.comparison.reason).toContain('Repeated coordinates');
    expect(e.comparison.assessable).toBe(false);
  });
  it('reveals a single outlier in ten pairwise comparisons and ensemble-centered variability', () => {
    const r=result(Array.from({length:5},(_,i)=>model(String(i),i===4?10:0)));
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']);
    expect(e.pairwise).toHaveLength(10);
    expect(e.pairwise.filter(p=>p.predictionBId==='4').every(p=>p.globalRmsd!>7)).toBe(true);
    expect(e.pairwise.filter(p=>p.predictionBId!=='4').every(p=>p.globalRmsd!<1e-9)).toBe(true);
    // Four coordinates at x, one at x+10: population positional RMS = 4 Å.
    expect(e.variability.find(v=>v.key==='B:1')?.variability).toBeCloseTo(4,8);
  });
  it('counts a contact present in exactly three of five assessable predictions', () => {
    const r=result(Array.from({length:5},(_,i)=>model(String(i),i>=3?10:0)));
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']);
    expect(e.contacts.find(c=>c.residueA==='1'&&c.residueB==='1')).toMatchObject({observedCount:3,assessableModelCount:5,fraction:0.6});
  });
  it('retains exact model membership and separates missing residues from absent contacts', () => {
    const r = result([model('present'), model('absent', 10), model('missing', 0, { missingResidue: true })]);
    const e = buildEnsembleAnalysis(r, r.predictions[0], chainAnchor, ['A', 'B']);
    const contact = e.contacts.find(c => c.residueA === '1' && c.residueB === '1')!;
    expect(contact).toMatchObject({ observedCount: 1, assessableModelCount: 2 });
    expect(contact.models.map(m => [m.predictionId, m.state])).toEqual([['present', 'present'], ['absent', 'absent'], ['missing', 'unassessable']]);
    expect(contact.models[2].reason).toContain('lack heavy-atom');
    expect(e.facts.strongestContactPersistence.every(c => !('models' in c))).toBe(true);
    expect(e.facts.lowestRecurrentContactPersistence.every(c => !('models' in c))).toBe(true);
  });
  it('keeps swapped-chain membership tied to correspondence, not chain labels', () => {
    const first = model('one');
    const shifted = model('two', 10);
    shifted.cif = shifted.cif.replace(/(ALA|GLY) ([AB]) /g, (_m, residue, chain) => `${residue} ${chain === 'A' ? 'B' : 'A'} `);
    const r = result([first, shifted]);
    const e = buildEnsembleAnalysis(r, first, chainAnchor, ['A', 'B']);
    expect(e.contacts.find(c => c.residueA === '1' && c.residueB === '1')?.models.map(m => m.state)).toEqual(['present', 'absent']);
  });
  it.each(['missingChain','missingResidue'] as const)('uses 4/4 when one model has %s', missing => {
    const r=result(Array.from({length:5},(_,i)=>model(String(i),0,i===4?{[missing]:true}:{})));
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']);
    expect(e.contacts.find(c=>c.residueA==='1'&&c.residueB==='1')).toMatchObject({observedCount:4,assessableModelCount:4,fraction:1});
    expect(e.variability.find(v=>v.key==='B:1')?.modelCount).toBe(4);
    expect(e.variability.find(v=>v.key==='A:1')?.modelCount).toBe(5);
  });
  it('does not silently fall back for a captured selection of fewer than three residues', () => {
    const r=result([model('one'),model('two',8)]);
    const e=buildEnsembleAnalysis(r,r.predictions[0],{kind:'selection',predictionId:'one',residueKeys:['A:1','A:2']},['A','B']);
    expect(e.pairwise[0].globalRmsd).toBeNull();
    expect(e.comparison.models.every(m=>!m.transformedCif&&m.anchorRmsd===null)).toBe(true);
    expect(e.comparison.models[1].reason).toBe('Not enough matching residues to align this selection.');
    expect(e.variability.every(v=>v.variability===null)).toBe(true);
    // Contact geometry is independent of the failed rigid fit.
    expect(e.contacts.length).toBeGreaterThan(0);
  });
  it('rejects stale selection identity, NaN coordinates, and a degenerate anchor', () => {
    const r=result([model('one'),model('two',8,{invalid:true})]);
    const e=buildEnsembleAnalysis(r,r.predictions[0],{kind:'selection',predictionId:'old-model',residueKeys:['A:1','A:2','A:3']});
    expect(e.pairwise[0].globalRmsd).toBeNull();
    expect(e.variability.every(v=>v.variability===null)).toBe(true);
    const straight=model('line'); straight.cif=straight.cif.replace(/ATOM[^\n]+/g,(row)=>{const a=row.split(' '); a[8]='0';a[9]='0';return a.join(' ');});
    const line=result([straight,{...straight,id:'line2'}]);
    expect(buildEnsembleAnalysis(line,straight).pairwise[0].globalRmsd).toBeNull();
  });
  it('has symmetric pairwise metrics under reordered predictions', () => {
    const r=result([model('one'),model('two',8)]);
    const first=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor,['A','B']).pairwise[0];
    const reversed=result([...r.predictions].reverse());
    const second=buildEnsembleAnalysis(reversed,r.predictions[0],chainAnchor,['A','B']).pairwise[0];
    expect(first.globalRmsd).toBeCloseTo(second.globalRmsd!,8);
    expect(first.interfaceRmsd).toBeCloseTo(second.interfaceRmsd!,8);
  });
  it('resolves selection and plot/contact actions through StructureIndex', () => {
    const r=result([model('one'),model('two',8)]), reference=r.predictions[0];
    const index=buildStructureIndex({predictionId:reference.id,cif:reference.cif,chains:r.chains});
    const targets=ensembleResidueTargets(index,['A:1','A:2','A:3'],reference,['A','B']);
    const selection=createSelectionSet(targets,'fixture');
    const captured=captureAlignmentSelection(index,selection,reference,['A','B']);
    expect(captured).toEqual({kind:'selection',predictionId:'one',residueKeys:['A:1','A:2','A:3']});
    const e=buildEnsembleAnalysis(r,reference,captured);
    expect(e.pairwise[0].anchorRmsd).toBeCloseTo(0,8);
    expect(remapAlignmentAnchor(captured,e.comparison,'two')).toEqual({...captured,predictionId:'two'});
  });
  it('keeps insertion codes distinct and excludes hetero atoms from the backbone fit', () => {
    const base=model('one');
    const withInsertion=base.cif.replace('_atom_site.Cartn_x','_atom_site.pdbx_PDB_ins_code\n_atom_site.Cartn_x').replace(/(ATOM \S+ C CA (?:ALA|GLY) [AB] \d+) /g,'$1 ? ');
    base.cif=withInsertion.replace('ATOM A1 C CA ALA A 2 ?', 'ATOM A1 C CA ALA A 1 A');
    base.cif=base.cif.replace('\n#','\nHETATM Z C CA LIG A 99 ? 900 900 900\n#');
    const r=result([base,{...base,id:'two'}]);
    const e=buildEnsembleAnalysis(r,base,chainAnchor,['A','B']);
    expect(e.variability.map(v=>v.key)).toContain('A:1');
    expect(e.variability.map(v=>v.key)).toContain('A:1A');
    expect(e.variability.map(v=>v.key)).not.toContain('A:99');
    expect(e.pairwise[0].matchedResidues).toBe(8);
  });
  it('supports auth chain/sequence identity and nucleic-acid representative atoms', () => {
    const base=model('one');
    base.cif=base.cif.replace('_atom_site.label_asym_id','_atom_site.label_asym_id\n_atom_site.auth_asym_id').replace('_atom_site.label_seq_id','_atom_site.label_seq_id\n_atom_site.auth_seq_id');
    base.cif=base.cif.replace(/ATOM (\S+) C CA (ALA|GLY) ([AB]) (\d+) /g,(_m,id,_res,chain,num)=>`ATOM ${id} P P DA ${chain} ${chain==='A'?'X':'Y'} ${num} ${Number(num)+100} `);
    const r=result([base,{...base,id:'two'}]);r.chains=r.chains.map(c=>({...c,id:c.id==='A'?'X':'Y',kind:'nucleic'}));
    const e=buildEnsembleAnalysis(r,base,{kind:'chain',chainId:'X'});
    expect(e.variability.map(v=>v.key)).toContain('X:101');
    expect(e.pairwise[0].anchorRmsd).toBeCloseTo(0,8);
  });
  it('leaves a lone valid coordinate unavailable rather than reporting zero variability', () => {
    const r=result([model('one'),model('two',0,{invalid:true})]);
    const e=buildEnsembleAnalysis(r,r.predictions[0],chainAnchor);
    expect(e.variability.every(v=>v.modelCount===1&&v.variability===null)).toBe(true);
  });
  it('refuses ambiguous partial chain identity instead of aligning by chain names alone', () => {
    const first=model('one');first.cif=first.cif.replaceAll('GLY','ALA');
    const second={...first,id:'two',cif:first.cif.replace(/ATOM B0[^\n]+\n/,'')};
    const r=result([first,second]);
    const e=buildEnsembleAnalysis(r,first,chainAnchor,['A','B']);
    expect(e.comparison.models[1].globalRmsd).toBeNull();
    expect(e.comparison.models[1].reason).toContain('ambiguous');
    expect(e.contacts.every(c=>c.assessableModelCount===1)).toBe(true);
  });

  it('remaps the interface with chain identity across reference changes and refuses missing correspondence', () => {
    const first = model('one');
    const swapped = {...model('two'), cif: model('two').cif.replace(/(ALA|GLY) ([AB]) /g, (_m, residue, chain) => `${residue} ${chain === 'A' ? 'B' : 'A'} `)};
    const r = result([first, swapped, model('missing', 0, {missingChain:true})]);
    const e = buildEnsembleAnalysis(r, first, chainAnchor, ['A','B']);
    expect(remapEnsembleInterface(['A','B'], e.comparison, 'two')).toEqual(['B','A']);
    expect(remapAlignmentAnchor(chainAnchor, e.comparison, 'two')).toEqual({kind:'chain',chainId:'B'});
    expect(remapEnsembleInterface(['A','B'], e.comparison, 'missing')).toBeUndefined();
  });

});
