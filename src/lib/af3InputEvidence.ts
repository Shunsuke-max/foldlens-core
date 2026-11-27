import { z } from 'zod';
import type { AF3Artifact } from '../types/af3';
import { resolveImportedReference } from './inputReferences';

const MsaSchema = z.object({
  state: z.enum(['absent', 'empty', 'available', 'missing', 'invalid']),
  sequenceCount: z.number().int().nonnegative().nullable(),
  uniqueSequenceCount: z.number().int().nonnegative().nullable(),
  meanQueryCoverage: z.number().min(0).max(1).nullable(),
  source: z.string().max(2000).nullable(),
});
export const InputConditionsSchema = z.object({
  totalInputCount: z.number().int().nonnegative(),
  entries: z.array(z.object({
    source: z.string().max(1100), dialect: z.string().max(80).nullable(),
    modelSeedCount: z.number().int().nonnegative().nullable(),
    bondedAtomPairCount: z.number().int().nonnegative().nullable(),
    customChemistryPresent: z.boolean(), totalEntityCount: z.number().int().nonnegative(),
    entities: z.array(z.object({
      label: z.string().max(120), chainIds: z.array(z.string().max(12)).max(64),
      kind: z.enum(['protein', 'rna', 'dna', 'ligand', 'ion']),
      sequenceLength: z.number().int().nonnegative().nullable(), copyCount: z.number().int().positive(),
      modificationCount: z.number().int().nonnegative(),
      unpairedMsa: MsaSchema, pairedMsa: MsaSchema,
      templateCount: z.number().int().nonnegative().nullable(),
      templateMappedQueryResidueCount: z.number().int().nonnegative().nullable(),
      missingTemplateFileCount: z.number().int().nonnegative(),
    })).max(64),
  })).max(32),
});
export type InputConditions = z.infer<typeof InputConditionsSchema>;
type Msa = z.infer<typeof MsaSchema>;
const object = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Resolve references only against files already imported. Never fetch an input path. */
function loadedText(files: AF3Artifact[], inputPath: string, reference: unknown) {
  return resolveImportedReference(files.filter(file => file.encoding === 'utf8' && file.content !== undefined), inputPath, reference);
}

function msaEvidence(entity: Record<string, unknown>, field: 'unpairedMsa' | 'pairedMsa', source: string, queryLength: number | null, files: AF3Artifact[]): Msa {
  const inline = entity[field], reference = entity[`${field}Path`];
  if (inline === undefined && reference === undefined) return { state:'absent',sequenceCount:null,uniqueSequenceCount:null,meanQueryCoverage:null,source:null };
  const loaded = loadedText(files, source, reference);
  const text = typeof inline === 'string' ? inline : loaded?.content;
  const provenance = typeof inline === 'string' ? `${source} · ${field}` : loaded?.path ?? `${source} · ${field}Path`;
  if (text === undefined) return {state:'missing',sequenceCount:null,uniqueSequenceCount:null,meanQueryCoverage:null,source:provenance};
  if (!text.trim()) return {state:'empty',sequenceCount:0,uniqueSequenceCount:0,meanQueryCoverage:null,source:provenance};
  const sequences: string[] = [];
  const stockholm = text.startsWith('# STOCKHOLM');
  if (text.trimStart().startsWith('>')) {
    let current: string | null = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith('>')) { if (current !== null) sequences.push(current); current = ''; }
      else if (current !== null && line && !line.startsWith('#')) current += line;
    }
    if (current !== null) sequences.push(current);
  } else if (stockholm) {
    const byName = new Map<string,string>();
    for (const line of text.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length === 2 && !parts[0].startsWith('#') && parts[0] !== '//') byName.set(parts[0],(byName.get(parts[0]) ?? '') + parts[1]);
    }
    for (const sequence of byName.values()) sequences.push(sequence);
  }
  const aligned = sequences.map(sequence => stockholm
    ? sequence.toUpperCase().replace(/[.,~]/g, '-')
    : sequence.replace(/[a-z.]/g, ''));
  if (!aligned.length || aligned.some(sequence => !sequence.length || !/^[A-Z*-]+$/.test(sequence))) return {state:'invalid',sequenceCount:null,uniqueSequenceCount:null,meanQueryCoverage:null,source:provenance};
  const coverage = queryLength && aligned.every(sequence => sequence.length === queryLength)
    ? aligned.reduce((sum,sequence) => sum + [...sequence].filter(character => character !== '-').length / queryLength,0) / aligned.length : null;
  return {state:'available',sequenceCount:aligned.length,uniqueSequenceCount:new Set(aligned).size,meanQueryCoverage:coverage,source:provenance};
}

const cache = new WeakMap<AF3Artifact[], InputConditions>();
export function buildInputConditions(files: AF3Artifact[] | undefined): InputConditions | undefined {
  if (!files) return undefined;
  const cached = cache.get(files);
  if (cached) return cached;
  const inputs = files.flatMap(file => {
    if (file.kind !== 'input' || !/\.json(?:\.zst)?$/i.test(file.path) || file.encoding !== 'utf8' || file.content === undefined) return [];
    try {
      const parsed: unknown = JSON.parse(file.content);
      return (Array.isArray(parsed) ? parsed : [parsed]).flatMap((value,index) => object(value) && Array.isArray(value.sequences) ? [{ file,value,index }] : []);
    } catch { return []; }
  });
  const result: InputConditions = { totalInputCount:inputs.length, entries:inputs.slice(0,32).map(({file,value,index}) => {
    const sequences = value.sequences as unknown[];
    const entities = sequences.flatMap((item, entityIndex) => {
      if (!object(item)) return [];
      const definition = (['protein','proteinChain','rna','rnaSequence','dna','dnaSequence','ligand','ion'] as const).find(key => object(item[key]));
      if (!definition) return [];
      const entity = item[definition] as Record<string,unknown>;
      const kind = definition === 'proteinChain' ? 'protein' : definition === 'rnaSequence' ? 'rna' : definition === 'dnaSequence' ? 'dna' : definition;
      const sequenceLength = typeof entity.sequence === 'string' ? entity.sequence.replace(/\s/g,'').length : null;
      const chainIds = (Array.isArray(entity.id) ? entity.id : typeof entity.id === 'string' ? [entity.id] : []).filter((id): id is string => typeof id === 'string' && id.length <= 12).slice(0,64);
      const templates = Array.isArray(entity.templates) ? entity.templates : null;
      const mapped = new Set<number>();
      let missingTemplateFileCount = 0;
      for (const template of templates ?? []) {
        if (!object(template)) continue;
        if (template.mmcifPath !== undefined && !loadedText(files,file.path,template.mmcifPath)) missingTemplateFileCount++;
        const queries = template.queryIndices, targets = template.templateIndices;
        if (!Array.isArray(queries) || !Array.isArray(targets) || queries.length !== targets.length) continue;
        queries.forEach((position,i) => { if (Number.isSafeInteger(position) && Number(position) >= 0 && sequenceLength !== null && Number(position) < sequenceLength && Number.isSafeInteger(targets[i]) && Number(targets[i]) >= 0) mapped.add(Number(position)); });
      }
      return [{kind, label:chainIds.length ? `${kind} ${chainIds.join(', ')}`.slice(0,120) : `${kind} entry ${entityIndex+1} (chain IDs unspecified)`,chainIds,sequenceLength,
        copyCount:chainIds.length || (Number.isSafeInteger(entity.count) && Number(entity.count)>0 ? Number(entity.count) : 1),
        modificationCount:Array.isArray(entity.modifications) ? entity.modifications.length : 0,
        unpairedMsa:msaEvidence(entity,'unpairedMsa',file.path,sequenceLength,files),pairedMsa:msaEvidence(entity,'pairedMsa',file.path,sequenceLength,files),
        templateCount:templates?.length ?? null,templateMappedQueryResidueCount:templates ? mapped.size : null,missingTemplateFileCount }];
    });
    return {source:`${file.path}${inputs.filter(input => input.file.path === file.path).length > 1 ? ` · entry ${index+1}` : ''}`,dialect:typeof value.dialect==='string'?value.dialect.slice(0,80):null,
      modelSeedCount:Array.isArray(value.modelSeeds)?value.modelSeeds.length:null,bondedAtomPairCount:Array.isArray(value.bondedAtomPairs)?value.bondedAtomPairs.length:null,
      customChemistryPresent:typeof value.userCCD==='string' && Boolean(value.userCCD.trim()) || typeof value.userCCDPath==='string',totalEntityCount:entities.length,entities:entities.slice(0,64)};
  }) };
  cache.set(files,result);
  return result;
}
