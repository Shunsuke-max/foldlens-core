export { cifPolymerEntityKinds } from './cifMetadata';
import { sha256 } from '@noble/hashes/sha2.js';
import { atomResidueIdentityKey, chooseChainNamespace, cifResidueMembership, parseAtomRows } from './structureIndex';
import type { ChainInfo, Prediction } from '../types/af3';

export type ProteinMetadata = { name?: string; source?: string; sequence?: string; conflict?: boolean };
export type ProteinMetadataMap = Record<string, ProteinMetadata>;
const amino = Object.fromEntries('ALA:A ARG:R ASN:N ASP:D CYS:C GLN:Q GLU:E GLY:G HIS:H ILE:I LEU:L LYS:K MET:M PHE:F PRO:P SER:S THR:T TRP:W TYR:Y VAL:V'.split(' ').map(x => x.split(':')));
const sequence = (value: unknown) => typeof value === 'string' && /^[ACDEFGHIKLMNPQRSTVWY]+$/.test(value.replace(/\s/g,'')) ? value.replace(/\s/g,'') : undefined;
const name = (value: unknown) => typeof value === 'string' && value.trim().length <= 100 && !/^(?:protein|unknown|unnamed|polypeptide|entity|\?|\.)$/i.test(value.trim()) ? value.trim() || undefined : undefined;

function proteinAtomContext(cif: string) {
  const allRows = parseAtomRows(cif, false), membership = cifResidueMembership(cif, allRows);
  const observed = allRows.filter(row => [row.x, row.y, row.z].every(Number.isFinite));
  return { ...membership, observed, polymers: observed.filter(row => membership.polymerResidues.has(atomResidueIdentityKey(row))) };
}

function cifProteinMetadataFromContext(context: ReturnType<typeof proteinAtomContext>, source: string): ProteinMetadataMap {
  const cats = context.categories, atoms = context.polymers, result: ProteinMetadataMap = {};
  for (const chain of new Set(atoms.map(a => a.authAsymId ?? a.labelAsymId!))) {
    const rows = atoms.filter(a => (a.authAsymId ?? a.labelAsymId) === chain);
    const ids = new Set(rows.flatMap(a => [...(context.residueEntities.get(atomResidueIdentityKey(a)) ?? [])]));
    if (ids.size > 1) { result[chain] = { conflict: true }; continue; }
    if (ids.size !== 1) continue;
    const entity = [...ids][0];
    const entities = (cats.get('_entity') ?? []).filter(r => r['_entity.id'] === entity);
    const polymers = (cats.get('_entity_poly') ?? []).filter(r => r['_entity_poly.entity_id'] === entity && r['_entity_poly.type'] === 'polypeptide(L)');
    if (polymers.length !== 1) continue;
    const full = sequence(polymers[0]['_entity_poly.pdbx_seq_one_letter_code_can']);
    // Modified residues must not be treated as an identical unmodified protein.
    const raw = sequence(polymers[0]['_entity_poly.pdbx_seq_one_letter_code']);
    const safeSequence = full && raw === full && rows.every(a => !!amino[a.residueName] && !!a.labelSeqId && Number.isSafeInteger(Number(a.labelSeqId)) && full[Number(a.labelSeqId) - 1] === amino[a.residueName]) ? full : undefined;
    const names = new Set(entities.map(r => name(r['_entity.pdbx_description'])).filter(Boolean));
    result[chain] = { name: names.size === 1 ? [...names][0] : undefined, source: `${source} · _entity.pdbx_description`, sequence: safeSequence, conflict: names.size > 1 };
  }
  return result;
}

export function cifProteinMetadata(cif: string, source: string): ProteinMetadataMap {
  return cifProteinMetadataFromContext(proteinAtomContext(cif), source);
}

/** Explicit JSON IDs plus exact, complete label-sequence coordinates; no order/path-name inference. */
export function jsonProteinMetadata(cif:string, entries:{path:string;value:Record<string,unknown>}[]):ProteinMetadataMap {
  const atoms=parseAtomRows(cif), result:ProteinMetadataMap={};
  for(const entry of entries)for(const item of Array.isArray(entry.value.sequences)?entry.value.sequences:[]) {
    const protein=item?.protein??item?.proteinChain;if(!protein||typeof protein!=='object')continue;
    const ids=typeof protein.id==='string'?[protein.id]:Array.isArray(protein.id)?protein.id:[];
    const seq=sequence(protein.sequence);if(!seq||protein.modifications?.length)continue;
    for(const id of ids) {
      if(typeof id!=='string')continue;
      const rows=atoms.filter(a=>a.labelAsymId===id);if(!rows.length)continue;
      const chains=new Set(rows.map(a=>a.authAsymId??a.labelAsymId));if(chains.size!==1)continue;
      const residues=new Map<string,Set<string>>();for(const a of rows){const key=a.labelSeqId??'';const set=residues.get(key)??new Set();set.add(a.residueName);residues.set(key,set);}
      if(residues.size!==seq.length||[...seq].some((aa,i)=>{const codes=residues.get(String(i+1));return !codes||codes.size!==1||amino[[...codes][0]]!==aa;}))continue;
      const chain=[...chains][0]!; const candidate:ProteinMetadata={name:name(protein.name)??name(protein.description),source:`${entry.path} · sequences protein ${id}`,sequence:seq};
      result[chain]=mergeMetadata(result[chain],candidate);
    }
  }
  return result;
}
function mergeMetadata(a:ProteinMetadata|undefined,b:ProteinMetadata):ProteinMetadata {
  if(!a)return b;
  const conflict=!!(a.conflict||b.conflict||(a.name&&b.name&&a.name!==b.name)||(a.sequence&&b.sequence&&a.sequence!==b.sequence));
  return conflict?{conflict:true}:{name:a.name??b.name,source:a.name?a.source:b.source,sequence:a.sequence??b.sequence};
}
export function validProteinMetadata(value:unknown):value is ProteinMetadataMap {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  return Object.entries(value).length<=256&&Object.entries(value).every(([id,m])=>id.length<=100&&m&&typeof m==='object'&&!Array.isArray(m)
    &&(m.name===undefined||name(m.name)===m.name)&&(m.source===undefined||typeof m.source==='string'&&m.source.length<=2048)
    &&(m.sequence===undefined||typeof m.sequence==='string'&&m.sequence.length<=100000&&sequence(m.sequence)===m.sequence)
    &&(m.conflict===undefined||typeof m.conflict==='boolean'));
}
export function predictionProteinMetadata(prediction:Prediction, chains:ChainInfo[] = []):ProteinMetadataMap {
  // Stored/CIF metadata uses author IDs, including existing saved sessions.
  // The editor, registry and residue labels must instead share the index's namespace.
  const context = proteinAtomContext(prediction.cif);
  const source=cifProteinMetadataFromContext(context,prediction.path);
  for(const [id,meta] of Object.entries(validProteinMetadata(prediction.proteinMetadata)?prediction.proteinMetadata:{})) source[id]=mergeMetadata(source[id],meta);
  if (!Object.keys(source).length) return source;
  const allRows = context.observed, rows = context.polymers;
  const declared=new Set(prediction.confidence?.tokenResidues?.flatMap(token=>token.chainNamespace?[token.chainNamespace]:[]) ?? []);
  const preferred=prediction.summary.chainIds ?? prediction.confidence?.tokenChainIds;
  const namespace=declared.size===1?[...declared][0]:chooseChainNamespace(allRows,
    preferred?.length?preferred:chains.flatMap(chain=>[chain.id,...(chain.sourceChainIds??[])]));
  const owners=new Map<string,Set<string>>();
  for(const row of rows) {
    const auth=row.authAsymId??row.labelAsymId!, physical=row.labelAsymId??auth;
    const set=owners.get(auth)??new Set<string>();set.add(physical);owners.set(auth,set);
  }
  const result:ProteinMetadataMap={};
  const seen=new Set<string>();
  for(const row of rows) {
    const auth=row.authAsymId??row.labelAsymId!, id=namespace==='label'?row.labelAsymId??auth:auth;
    const pair=JSON.stringify([auth,id]);
    if(seen.has(pair)||!source[auth])continue;
    seen.add(pair);
    const meta=owners.get(auth)!.size===1?source[auth]:{conflict:true};
    result[id]=mergeMetadata(result[id],meta);
  }
  return result;
}
export function metadataNames(predictions:Prediction[], chains:ChainInfo[] = []) {
  return Object.fromEntries(predictions.map(p=>[p.id,Object.fromEntries(Object.entries(predictionProteinMetadata(p,chains)).flatMap(([id,m])=>m.name&&!m.conflict?[[id,m.name]]:[]))]).filter(([,names])=>Object.keys(names).length));
}
const key='foldlens:confirmed-protein-names:v1';
type Registry=Record<string,string[]>;
const digest=(seq:string)=>Array.from(sha256(new TextEncoder().encode(seq)),v=>v.toString(16).padStart(2,'0')).join('');
function registry():Registry {
  try {const value=JSON.parse(localStorage.getItem(key)??'{}');if(!value||Array.isArray(value)||typeof value!=='object')return {};return Object.fromEntries(Object.entries(value).slice(-1000).filter(([k,v])=>/^[a-f0-9]{64}$/.test(k)&&Array.isArray(v)&&v.length<=20&&v.every(n=>name(n)===n))) as Registry;}catch{return {};}
}
export function nameSuggestions(meta:ProteinMetadataMap):Record<string,string[]> {
  const saved=registry();return Object.fromEntries(Object.entries(meta).map(([id,m])=>[id,m.sequence&&!m.conflict?saved[digest(m.sequence)]??[]:[]]));
}
export function rememberProteinNames(meta:ProteinMetadataMap,names:Record<string,string>):boolean {
  try {const saved=registry();for(const [id,n] of Object.entries(names)){const m=meta[id];if(m?.sequence&&!m.conflict&&name(n)){const hash=digest(m.sequence);saved[hash]=[...new Set([...(saved[hash]??[]),n.trim()])].slice(-20);}}localStorage.setItem(key,JSON.stringify(Object.fromEntries(Object.entries(saved).slice(-1000))));return true;}catch{return false;}
}
