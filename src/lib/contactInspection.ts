import type { StructureIndex, SelectionSet, SelectionTarget, AtomRecord } from '../types/structure';
import { analyzeInterfaceContacts } from './interfaceContacts';
import { coordinateNamespaceForIndex, coordinateResidueLookup } from './structureIndex';
import { residueIdentity } from './residueIdentity';
export type ContactRow = { id:string; label:string; targets:SelectionTarget[] };
export function referenceContactRows(index:StructureIndex,cif:string,pair:[string,string],names:Record<string,string>,locale:'en'|'ja'='en') {
  const chainIds = [...new Set([...index.chains.values()].flatMap(chain => chain.logicalChainIds))];
  const namespace = index.coordinateNamespace ?? coordinateNamespaceForIndex(index, chainIds.length ? chainIds : pair);
  const analysis=analyzeInterfaceContacts(cif,[pair],undefined,namespace).get(pair.join('\0'))!;
  const lookup=coordinateResidueLookup(index,namespace);
  const rows:ContactRow[]=analysis.signature.flatMap(id=>{
    const residues=id.split('|'),keys=pair.map((c,i)=>lookup.get(`${c}:${residues[i]}`)??[]);
    if(keys.some(k=>k.length!==1))return [];
    const targets:SelectionTarget[]=keys.map(k=>({kind:'residue',predictionId:index.predictionId,residueKey:k[0]}));
    const labels=keys.map(k=>residueIdentity(index,k[0],names,'',locale)?.replace(/ · $/,'')??(locale==='ja'?'残基不明':'Unknown residue'));
    return [{id,label:labels.join(' ↔ '),targets}];
  });
  rows.sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
  return {rows,total:analysis.contactCount,available:analysis.available};
}
export type ContactLink = { start:{x:number;y:number;z:number};end:{x:number;y:number;z:number};distance:number };
export function selectedContactLink(index:StructureIndex,selection:SelectionSet|null):ContactLink|undefined {
  const targets=selection?.targets;
  if(targets?.length!==2||targets.some(t=>t.kind!=='residue'||t.predictionId!==index.predictionId))return;
  const residues=targets.map(t=>t.kind==='residue'?index.residues.get(t.residueKey):undefined);
  if(!residues[0]||!residues[1]||residues[0].chainKey===residues[1].chainKey)return;
  const groups=residues.map(r=>(index.residueAtoms.get(r!.residueKey)??[]).map(k=>index.atoms.get(k)!).filter(a=>!['H','D'].includes(a.element.toUpperCase())&&(!a.altLoc||['A','1'].includes(a.altLoc))));
  let best:{a:AtomRecord;b:AtomRecord;distance:number}|undefined;
  for(const a of groups[0])for(const b of groups[1]){const distance=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);if(distance<=5&&(!best||distance<best.distance))best={a,b,distance};}
  return best?{start:{x:best.a.x,y:best.a.y,z:best.a.z},end:{x:best.b.x,y:best.b.y,z:best.b.z},distance:best.distance}:undefined;
}
