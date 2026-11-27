import { atomResidueIdentityKey, chooseChainNamespace, cifResidueMembership, parseAtomRows } from './structureIndex';
import { sha256 } from '@noble/hashes/sha2.js';
import { jsonProteinMetadata } from './proteinNameMetadata';
import { confidenceDimensionsMatch } from './confidence';
import { Decompress } from 'fzstd';
import { strFromU8, unzip, type UnzipFileInfo } from 'fflate';
import type { AF3Confidence, AF3Result, AF3Summary, ChainInfo, Prediction, TokenResidue } from '../types/af3';
import { MAX_CONFIDENCE_MATRIX_TOKENS, MAX_STRUCTURE_TOKENS, MAX_STRUCTURE_CHAINS } from '../types/structure';
import type { ImportManifest, ImportMode, ImportProgress } from '../types/import';
import { artifactKind, base64Bytes, rankingRows, MAX_IMPORTED_FILES } from './af3Artifacts';
import { buildInputConditions } from './af3InputEvidence';
import { resolveImportedReference } from './inputReferences';

type TextEntry = { path: string; text: string; originalPath?: string; encoding?: 'base64'; bytes?: number };
type JsonEntry = TextEntry & { value: Record<string, unknown> };

const CIF_EXT = /\.(?:cif|mmcif)$/i;
const JSON_EXT = /\.json$/i;
const SUPPORTED_EXT = /\.(?:cif|mmcif|json|csv)(?:\.zst)?$|\.(?:a3m|fasta|fa|sto|npz|md)$/i;
const COMPRESSED_AF3_EXT = /\.(?:cif|mmcif|json|csv)\.zst$/i;
export const MAX_RELEVANT_BYTES = 256 * 1024 * 1024;
export const MAX_ZIP_BYTES = 256 * 1024 * 1024;
export const MAX_ARCHIVE_ENTRIES = 2_000;
export const MAX_ENTRY_NAME_LENGTH = 1_024;
export const MAX_COMPRESSION_RATIO = 1_000;
export const LARGE_RELEVANT_BYTES = 128 * 1024 * 1024;
const CHAIN_COLORS = ['#42bdf5', '#a9d94a', '#367de8', '#aa73df', '#f0b455', '#e4779d'];
const NUCLEOTIDES = new Set(['A', 'C', 'G', 'U', 'T', 'DA', 'DC', 'DG', 'DT', 'DU']);
const WATER_RESIDUES = new Set(['HOH', 'WAT', 'DOD']);
const AUXILIARY_STRUCTURE_DIRS = new Set(['template', 'templates', 'msa', 'msas', '__macosx']);

type EntityHint = Pick<ChainInfo, 'label' | 'kind' | 'range' | 'ligandCodes' | 'sourceChainIds' | 'instanceCount' | 'modelChainIds'> & { physicalChainIds?: string[] };

function fileStem(path: string) {
  return path.split('/').pop()!.replace(/\.(?:cif|mmcif|json|csv)$/i, '');
}

function directory(path: string) {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function isAuxiliaryStructure(path: string) {
  const parts = path.split('/');
  const directories = parts.slice(0, -1).map((part) => part.toLowerCase());
  const filename = parts.at(-1) ?? path;
  return directories.some((part) => AUXILIARY_STRUCTURE_DIRS.has(part))
    || /(?:^|[_-])template[_-]hit(?:[_-]|$)/i.test(filename);
}

type ArchiveAssessment = {
  manifest: ImportManifest;
  topPaths: Set<string>;
  ignoredFiles: number;
};

function normalizedArchivePath(path: string) {
  return path.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isVisibleArchiveEntry(path: string, size: number) {
  return size > 0 && !/(?:^|\/)__MACOSX\//i.test(path) && !/(?:^|\/)\.DS_Store$/i.test(path);
}

function validateArchiveEntries(rawEntries: Pick<UnzipFileInfo, 'name' | 'size' | 'originalSize'>[]) {
  if (rawEntries.length > MAX_ARCHIVE_ENTRIES) {
    throw new Error(`This ZIP contains more than ${MAX_ARCHIVE_ENTRIES.toLocaleString()} entries. Extract it first and choose only the AlphaFold 3 result files.`);
  }

  const entries = rawEntries.map((entry) => ({ ...entry, name: normalizedArchivePath(entry.name) }));
  for (const entry of entries) {
    if (entry.name.length > MAX_ENTRY_NAME_LENGTH) throw new Error('This ZIP contains an unusually long file name and was not opened.');
    if (entry.originalSize < 0 || entry.size < 0) throw new Error('This ZIP contains invalid entry sizes and was not opened.');
  }

  const relevant = entries.filter((entry) => SUPPORTED_EXT.test(entry.name));
  for (const entry of relevant) {
    if (entry.originalSize > MAX_RELEVANT_BYTES) throw new Error(`“${entry.name}” expands beyond the 256 MB per-file limit.`);
    if (entry.originalSize > 1024 * 1024 && entry.originalSize / Math.max(1, entry.size) > MAX_COMPRESSION_RATIO) {
      throw new Error(`“${entry.name}” has an unsafe compression ratio and was not opened.`);
    }
  }
  return entries;
}

export function assessArchiveEntries(
  rawEntries: Pick<UnzipFileInfo, 'name' | 'size' | 'originalSize'>[],
  sourceName: string,
  compressedBytes: number,
  preferredCifPath?: string,
  templatePaths: ReadonlySet<string> = new Set(),
): ArchiveAssessment {
  const entries = validateArchiveEntries(rawEntries);
  const relevant = entries.filter(entry => SUPPORTED_EXT.test(entry.name));
  const candidateCifs = relevant.filter((entry) => CIF_EXT.test(entry.name.replace(/\.zst$/i, '')) && !isAuxiliaryStructure(entry.name) && !templatePaths.has(entry.name));
  const shallowestCif = candidateCifs.find(entry => entry.name === preferredCifPath) ?? [...candidateCifs].sort((a, b) => a.name.split('/').length - b.name.split('/').length || a.name.localeCompare(b.name))[0];
  const topDirectory = shallowestCif ? directory(shallowestCif.name) : undefined;
  const topPaths = new Set(relevant.filter((entry) => {
    if (!shallowestCif || topDirectory === undefined) return false;
    if (templatePaths.has(entry.name)) return false;
    if (directory(entry.name) === sampleJobDirectory(shallowestCif.name) && directory(entry.name) !== topDirectory) return /(?:data|input)\.json(?:\.zst)?$|ranking.*\.csv(?:\.zst)?$/i.test(entry.name);
    if (directory(entry.name) !== topDirectory) return false;
    if (entry.name === shallowestCif.name) return true;
    const artifact = artifactIdentity(entry.name.replace(/\.zst$/i, ''));
    if (!artifact) return JSON_EXT.test(entry.name.replace(/\.zst$/i, '')) || /\.csv(?:\.zst)?$/i.test(entry.name);
    return artifactsMatch({ path: shallowestCif.name.replace(/\.zst$/i, ''), text: '' }, { path: entry.name.replace(/\.zst$/i, ''), text: '' });
  }).map((entry) => entry.name));
  const relevantExpandedBytes = relevant.reduce((sum, entry) => sum + entry.originalSize, 0);
  const topModelBytes = relevant.filter((entry) => topPaths.has(entry.name)).reduce((sum, entry) => sum + entry.originalSize, 0);
  const sampleIds = new Set(candidateCifs.map((entry) => sampleIdentity(entry.name)).filter((value): value is string => Boolean(value)));
  const estimatedPredictionCount = sampleIds.size || candidateCifs.length;
  const canOpenAll = relevantExpandedBytes <= MAX_RELEVANT_BYTES;
  const canOpenTop = topPaths.size > 0 && topModelBytes <= MAX_RELEVANT_BYTES;
  if (!canOpenAll && !canOpenTop) throw new Error('The structure and confidence data exceed the current 256 MB in-memory import limit, including the top model.');

  return {
    manifest: {
      sourceName,
      compressedBytes,
      relevantExpandedBytes,
      topModelBytes,
      entryCount: entries.length,
      relevantEntryCount: relevant.length,
      estimatedPredictionCount,
      canOpenAll,
      canOpenTop,
      requiresChoice: !canOpenAll || relevantExpandedBytes > LARGE_RELEVANT_BYTES,
    },
    topPaths,
    ignoredFiles: entries.filter((entry) => !SUPPORTED_EXT.test(entry.name) && isVisibleArchiveEntry(entry.name, entry.originalSize)).length,
  };
}

function artifactIdentity(path: string) {
  const match = fileStem(path).match(/^(.*?)(?:_(?:model|summary_confidences?|confidences?|full_data))(?:[_-](\d+))?$/i);
  if (!match) return undefined;
  return { base: match[1].toLowerCase(), index: match[2] };
}

function sampleIdentity(path: string) {
  const match = path.match(/seed[-_]?(\d+).*sample[-_]?(\d+)/i);
  return match ? `${match[1]}:${match[2]}` : undefined;
}

function sampleJobDirectory(path: string) {
  const position = path.search(/(?:^|\/)seed[-_]?\d+[_-]sample[-_]?\d+(?:\/|$)/i);
  return position >= 0 ? path.slice(0,position).replace(/\/$/,'') : directory(path);
}

function inputsForPath(path: string, entries: JsonEntry[]) {
  const job = sampleJobDirectory(path);
  return entries.filter(entry => [job, `${job ? job + '/' : ''}inputs`, `${job ? job + '/' : ''}input`].includes(directory(entry.path)));
}

function referencedTemplatePaths(inputs: JsonEntry[], files: Array<{ path: string; originalPath?: string }>) {
  const paths = new Set<string>();
  for (const input of inputs) {
    if (!Array.isArray(input.value.sequences)) continue;
    for (const item of input.value.sequences) {
      if (!item || typeof item !== 'object') continue;
      for (const definition of Object.values(item)) {
        if (!definition || typeof definition !== 'object' || !('templates' in definition) || !Array.isArray(definition.templates)) continue;
        for (const template of definition.templates) {
          if (!template || typeof template !== 'object') continue;
          const file = resolveImportedReference(files, input.path, template.mmcifPath);
          if (file && CIF_EXT.test(file.path.replace(/\.zst$/i, ''))) paths.add(file.path);
        }
      }
    }
  }
  return paths;
}

function artifactsMatch(cif: TextEntry, artifact: TextEntry) {
  if (directory(cif.path) !== directory(artifact.path)) return false;
  const cifIdentity = artifactIdentity(cif.path);
  const artifactFileIdentity = artifactIdentity(artifact.path);
  if (!cifIdentity || !artifactFileIdentity || cifIdentity.base !== artifactFileIdentity.base) return false;
  if (cifIdentity.index !== artifactFileIdentity.index) return false;
  return sampleIdentity(cif.path) === sampleIdentity(artifact.path);
}

function scalar(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function boolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 0 || value === 0.0) return false;
  if (value === 1 || value === 1.0) return true;
  return undefined;
}

function numberMatrix(value: unknown): number[][] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const rows: number[][] = [];
  let width: number | undefined;
  for (const candidate of value) {
    if (!Array.isArray(candidate) || candidate.length === 0) return undefined;
    if (width === undefined) width = candidate.length;
    if (candidate.length !== width || candidate.some((item) => typeof item !== 'number' || !Number.isFinite(item))) return undefined;
    rows.push(candidate as number[]);
  }
  return rows;
}

function squareNumberMatrix(value: unknown, maximumDimension = MAX_CONFIDENCE_MATRIX_TOKENS) {
  if (Array.isArray(value) && value.length > maximumDimension) {
    throw new Error(`This confidence matrix exceeds the ${maximumDimension.toLocaleString()}-token limit. Import a smaller result.`);
  }
  const matrix = numberMatrix(value);
  return matrix?.every((row) => row.length === matrix.length) ? matrix : undefined;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  // Filtering invalid elements would shift chain/token indices.
  return value.length && value.every(item => typeof item === 'string') ? value as string[] : undefined;
}

function numberArray(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.length && value.every(item => typeof item === 'number' && Number.isFinite(item)) ? value as number[] : undefined;
}

function tokenizeCifRow(line: string) {
  return line.match(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\S+/g)?.map((token) => {
    if ((token.startsWith("'") && token.endsWith("'")) || (token.startsWith('"') && token.endsWith('"'))) return token.slice(1, -1);
    return token;
  }) ?? [];
}

export function parseCifTokens(cif: string, expectedChainIds?: string[], expectedResidueIds?: number[]): { residues: TokenResidue[]; bFactors: number[] } {
  const rows = parseAtomRows(cif, false);
  const expected = new Set(expectedChainIds ?? []);
  const labelHits = rows.filter(row => row.labelAsymId && expected.has(row.labelAsymId)).length;
  const authHits = rows.filter(row => row.authAsymId && expected.has(row.authAsymId)).length;
  const chainNamespace = authHits >= labelHits && rows.some(row => row.authAsymId) ? 'auth' : 'label';
  const chainOf = (row: typeof rows[number]) => (chainNamespace === 'auth' ? row.authAsymId : row.labelAsymId) ?? row.labelAsymId ?? row.authAsymId;
  const matches = (namespace: 'label' | 'auth') => {
    const keys = new Set(rows.map(row => `${chainOf(row)}:${namespace === 'auth' ? row.authSeqId : row.labelSeqId}`));
    return (expectedResidueIds ?? []).filter((id,i) => keys.has(`${expectedChainIds?.[i]}:${id}`)).length;
  };
  const sequenceNamespace = expectedResidueIds?.length && matches('label') > matches('auth') ? 'label' : chainNamespace;
  const tokens: Array<{ residue: TokenResidue; values: number[] }> = [];
  const byKey = new Map<string,number>();
  for (const row of rows) {
    const chainId = chainOf(row);
    const seq = sequenceNamespace === 'auth' ? row.authSeqId ?? row.labelSeqId : row.labelSeqId ?? row.authSeqId;
    if (!chainId || !seq) continue;
    const residueId = `${seq}${row.insertionCode ?? ''}`;
    const hetero = row.group === 'HETATM';
    const key = `${chainId}:${residueId}:${row.residueName}${hetero ? ':' + row.atomName : ''}`;
    let index = byKey.get(key);
    if (index === undefined) {
      index = tokens.length; byKey.set(key,index);
      const n = Number(seq);
      tokens.push({residue:{tokenIndex:index,chainId,residueId,residueNumber:Number.isSafeInteger(n)?n:undefined,residueName:row.residueName,isHetero:hetero,sequenceNamespace,chainNamespace},values:[]});
    }
    if (Number.isFinite(row.bFactor)) tokens[index].values.push(row.bFactor!);
  }
  return {residues:tokens.map(t=>t.residue),bFactors:tokens.map(t=>t.values.length?t.values.reduce((a,b)=>a+b,0)/t.values.length:NaN)};
}

function isAlphaFoldGeneratedCif(cif: string) {
  if (/_ma_qa_metric(?:_local)?\./i.test(cif)) return true;
  const softwareMetadata = cif.search(/_software\.name/i);
  return softwareMetadata >= 0 && /\bAlphaFold(?:Server|\s+3)?\b/i.test(cif.slice(softwareMetadata, softwareMetadata + 4096));
}

function parseSummary(value: Record<string, unknown>): AF3Summary | null {
  const summary: AF3Summary = {
    ptm: scalar(value.ptm ?? value.pTM),
    iptm: scalar(value.iptm ?? value.ipTM),
    rankingScore: scalar(value.ranking_score ?? value.rankingScore),
    hasClash: boolean(value.has_clash ?? value.hasClash),
    fractionDisordered: scalar(value.fraction_disordered ?? value.fractionDisordered),
    chainIds: stringArray(value.chain_ids ?? value.chainIds),
    chainPtm: numberArray(value.chain_ptm ?? value.chainPtm),
    chainIptm: numberArray(value.chain_iptm ?? value.chainIptm),
    chainPairIptm: squareNumberMatrix(value.chain_pair_iptm ?? value.chainPairIptm, 256),
    chainPairPaeMin: squareNumberMatrix(value.chain_pair_pae_min ?? value.chainPairPaeMin, 256),
  };
  return Object.values(summary).some((item) => item !== undefined) ? summary : null;
}

function parseConfidence(value: Record<string, unknown>): AF3Confidence | null {
  for (const field of ['token_chain_ids', 'tokenChainIds', 'token_res_ids', 'tokenResidueIds', 'token_plddts', 'tokenPlddts']) {
    if (Array.isArray(value[field]) && value[field].length > MAX_STRUCTURE_TOKENS) {
      throw new Error(`This confidence file exceeds the ${MAX_STRUCTURE_TOKENS.toLocaleString()}-token limit. Import a smaller result.`);
    }
  }
  const confidence: AF3Confidence = {
    pae: squareNumberMatrix(value.pae ?? value.full_pae ?? value.predicted_aligned_error),
    tokenChainIds: stringArray(value.token_chain_ids ?? value.tokenChainIds),
    tokenResidueIds: numberArray(value.token_res_ids ?? value.tokenResidueIds)?.every(Number.isSafeInteger) ? numberArray(value.token_res_ids ?? value.tokenResidueIds) : undefined,
    tokenPlddts: numberArray(value.token_plddts ?? value.tokenPlddts),
    atomPlddts: numberArray(value.atom_plddts ?? value.atomPlddts),
    atomChainIds: stringArray(value.atom_chain_ids ?? value.atomChainIds),
    contactProbs: squareNumberMatrix(value.contact_probs ?? value.contactProbs),
  };
  if (!confidenceDimensionsMatch(confidence)) throw new Error('Confidence arrays have inconsistent token or atom counts. Import matching confidence files.');
  return Object.values(confidence).some((item) => item !== undefined) ? confidence : null;
}

function sharedNameScore(aPath: string, bPath: string) {
  let score = directory(aPath) === directory(bPath) ? 10 : 0;
  const a = fileStem(aPath).toLowerCase().split(/[_\-.]+/).filter(Boolean);
  const b = new Set(fileStem(bPath).toLowerCase().split(/[_\-.]+/).filter(Boolean));
  for (const token of a) {
    if (b.has(token) && !['model', 'summary', 'confidence', 'confidences'].includes(token)) score += 1;
  }
  const aSample = aPath.match(/(?:sample|model)[-_]?(\d+)/i)?.[1];
  const bSample = bPath.match(/(?:sample|model)[-_]?(\d+)/i)?.[1];
  if (aSample && bSample && aSample === bSample) score += 6;
  return score;
}

function closest<T extends TextEntry>(cif: TextEntry, entries: T[]) {
  return entries
    .filter((entry) => artifactsMatch(cif, entry))
    .sort((a, b) => sharedNameScore(cif.path, b.path) - sharedNameScore(cif.path, a.path))[0];
}

function humanizeJobName(path: string) {
  return fileStem(path)
    .replace(/(?:_seed[-_]?\d+)?(?:_sample[-_]?\d+)?_model(?:_\d+)?$/i, '')
    .replace(/^(?:fold[_-])?/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'AlphaFold 3 result';
}

function idsFor(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return stringArray(value) ?? [];
}

function entityHints(entries: JsonEntry[]): Map<string, EntityHint> {
  const result = new Map<string, EntityHint>();
  for (const entry of entries) {
    const sequences = Array.isArray(entry.value.sequences) ? entry.value.sequences : [];
    let implicitChainIndex = 0;
    for (const item of sequences) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      const definitions: Array<[string, ChainInfo['kind'], string]> = [
        ['protein', 'protein', 'Protein'], ['proteinChain', 'protein', 'Protein'],
        ['rna', 'nucleic', 'RNA'], ['rnaSequence', 'nucleic', 'RNA'],
        ['dna', 'nucleic', 'DNA'], ['dnaSequence', 'nucleic', 'DNA'],
        ['ligand', 'ligand', 'Ligand'], ['ion', 'ligand', 'Ion'],
      ];
      for (const [key, kind, name] of definitions) {
        const raw = record[key];
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
        const entity = raw as Record<string, unknown>;
        const sequence = typeof entity.sequence === 'string' ? entity.sequence : undefined;
        const ligandCodes = stringArray(entity.ccdCodes ?? entity.ccd_codes)?.map((code) => code.replace(/^CCD_/i, ''))
          ?? (typeof entity.ligand === 'string' ? [entity.ligand.replace(/^CCD_/i, '')] : undefined)
          ?? (typeof entity.ion === 'string' ? [entity.ion] : undefined);
        const ligandName = ligandCodes?.join(', ')
          ?? (typeof entity.ligand === 'string' ? entity.ligand.replace(/^CCD_/i, '') : undefined)
          ?? (typeof entity.ion === 'string' ? entity.ion : undefined)
          ?? (typeof entity.smiles === 'string' ? 'custom ligand' : undefined);
        const count = Math.floor(Math.max(1, Math.min(64, scalar(entity.count) ?? 1)));
        const explicitIds = idsFor(entity.id ?? entity.ids);
        if (explicitIds.length) implicitChainIndex += count;
        const resolvedIds = explicitIds.length ? explicitIds : Array.from({ length: count }, () => {
          const index = implicitChainIndex++;
          let value = index;
          let id = '';
          do {
            id = String.fromCharCode(65 + value % 26) + id;
            value = Math.floor(value / 26) - 1;
          } while (value >= 0);
          return id;
        });
        for (const id of resolvedIds) {
          result.set(id, {
            kind,
            label: kind === 'ligand' && ligandName ? `${name} · ${ligandName}` : `${name} · Chain ${id}`,
            range: sequence ? `1–${sequence.replace(/\s/g, '').length}` : undefined,
            ligandCodes: kind === 'ligand' ? ligandCodes : undefined,
            sourceChainIds: kind === 'ligand' ? [id] : undefined,
            instanceCount: kind === 'ligand' && resolvedIds.length === 1 ? count : undefined,
          });
        }
      }
    }
  }
  return result;
}

/** Input IDs identify label chains; expose their kinds in the established coordinate namespace. */
function predictionEntityHints(prediction: Prediction, entries: JsonEntry[]) {
  const hints = entityHints(entries), rows = parseAtomRows(prediction.cif, false);
  const declared = new Set(prediction.confidence?.tokenResidues?.flatMap(token => token.chainNamespace ? [token.chainNamespace] : []) ?? []);
  const namespace = declared.size === 1 ? [...declared][0]
    : chooseChainNamespace(rows, prediction.summary.chainIds ?? prediction.confidence?.tokenChainIds ?? []);
  const result = new Map<string, EntityHint>();
  // Reserve polymer IDs before assigning logical IDs to ligands that share author chains.
  const ordered = [...hints].sort((a, b) => Number(a[1].kind === 'ligand') - Number(b[1].kind === 'ligand'));
  for (const [inputId, hint] of ordered) {
    const matching = rows.filter(row => (row.labelAsymId ?? row.authAsymId) === inputId
      && (hint.kind !== 'ligand' || !hint.ligandCodes?.length || hint.ligandCodes.includes(row.residueName)));
    const ids = new Set(matching.map(row => namespace === 'auth' ? row.authAsymId ?? row.labelAsymId! : row.labelAsymId ?? row.authAsymId!));
    if (ids.size > 1) throw new Error(`Input chain ${inputId} maps to multiple coordinate chains. Import an unambiguous result.`);
    const coordinateId = [...ids][0] ?? inputId;
    const id = hint.kind === 'ligand' ? result.has(inputId) ? `ligand:${inputId}` : inputId : coordinateId;
    const existing = result.get(id);
    if (existing && existing.kind !== hint.kind) throw new Error(`These inputs define chain ${id} as different entity types. Import each job separately.`);
    const suffix = ` · Chain ${inputId}`;
    result.set(id, { ...hint,
      label: hint.label.endsWith(suffix) ? `${hint.label.slice(0, -suffix.length)} · Chain ${id}` : hint.label,
      ...(hint.kind === 'ligand' ? { sourceChainIds: [coordinateId], physicalChainIds: [...new Set(matching.map(row => row.labelAsymId ?? row.authAsymId!))] } : {}),
    });
  }
  return result;
}

function cifEntityHints(cif: string, expectedChainIds?: string[], knownHints: ReadonlyMap<string, EntityHint> = new Map()): Map<string, EntityHint> {
  const parsed = parseCifTokens(cif, expectedChainIds);
  const rows = parseAtomRows(cif, false), membership = cifResidueMembership(cif, rows), physicalPolymers = membership.polymerResidues;
  const declaredKinds = new Map<string, Set<ChainInfo['kind']>>();
  const chainNamespace = parsed.residues[0]?.chainNamespace, sequenceNamespace = parsed.residues[0]?.sequenceNamespace;
  const claimed = [...knownHints.values()].filter(hint => hint.kind === 'ligand');
  const isClaimed = (row: (typeof rows)[number]) => claimed.some(hint =>
    hint.physicalChainIds?.includes(row.labelAsymId ?? row.authAsymId!)
    && (!hint.ligandCodes?.length || hint.ligandCodes.includes(row.residueName)));
  const physicalResidues = new Map<string, TokenResidue & { physicalKey: string; polymer: boolean }>();
  for (const row of rows) {
    const key = atomResidueIdentityKey(row);
    const chainId = (chainNamespace === 'auth' ? row.authAsymId : row.labelAsymId) ?? row.labelAsymId ?? row.authAsymId;
    const seq = (sequenceNamespace === 'auth' ? row.authSeqId : row.labelSeqId) ?? row.labelSeqId ?? row.authSeqId;
    if (!chainId || !seq) continue;
    if (physicalPolymers.has(key)) {
      const kinds = declaredKinds.get(chainId) ?? new Set();
      for (const entity of membership.residueEntities.get(key) ?? []) {
        const kind = membership.polymerKinds.get(entity); if (kind) kinds.add(kind);
      }
      declaredKinds.set(chainId, kinds);
    }
    const n = Number(seq);
    if (isClaimed(row) && !physicalPolymers.has(key)) continue;
    if (!physicalResidues.has(key)) physicalResidues.set(key, { physicalKey: key, polymer: physicalPolymers.has(key),
      tokenIndex: physicalResidues.size, chainId, residueId: `${seq}${row.insertionCode ?? ''}`,
      residueNumber: Number.isSafeInteger(n) ? n : undefined, residueName: row.residueName, isHetero: row.group === 'HETATM' });
  }
  const byChain = new Map<string, Array<TokenResidue & { physicalKey: string; polymer: boolean }>>();
  physicalResidues.forEach((residue) => byChain.set(residue.chainId, [...(byChain.get(residue.chainId) ?? []), residue]));
  const result = new Map<string, EntityHint>();
  const coveredResidues = new Set<string>();
  for (const [id, residues] of byChain) {
    const meaningful = residues.filter((residue) => !WATER_RESIDUES.has((residue.residueName ?? '').toUpperCase()));
    if (!meaningful.length) continue;
    const polymerTokens = meaningful.filter(residue => residue.polymer);
    const classificationResidues = polymerTokens.length ? polymerTokens : meaningful;
    const uniqueResidues = new Set(classificationResidues.map(residue => residue.physicalKey));
    const names = classificationResidues.map((residue) => residue.residueName ?? '').filter(Boolean);
    const nucleic = names.length > 0 && names.every((name) => NUCLEOTIDES.has(name.toUpperCase()));
    const ligand = polymerTokens.length === 0 && (classificationResidues.every((residue) => residue.isHetero) || uniqueResidues.size <= 2 && classificationResidues.length > uniqueResidues.size * 2);
    const kinds = declaredKinds.get(id);
    const kind: ChainInfo['kind'] = kinds?.size === 1 ? [...kinds][0] : nucleic ? 'nucleic' : ligand ? 'ligand' : 'protein';
    // A partial input may already own this coordinate ID. Infer remaining ligands separately.
    if (kind === 'ligand' && knownHints.has(id)) continue;
    if (kind === 'ligand') meaningful.forEach(residue => coveredResidues.add(residue.physicalKey));
    const ligandCodes = kind === 'ligand' ? [...new Set(names.map((name) => name.toUpperCase()))] : undefined;
    const numbers = classificationResidues.map((residue) => residue.residueNumber).filter((value): value is number => value !== undefined);
    const range = numbers.length ? `${Math.min(...numbers)}–${Math.max(...numbers)}` : undefined;
    result.set(id, {
      kind,
      label: kind === 'ligand' && ligandCodes?.length ? `Ligand · ${ligandCodes.join(', ')}` : `${kind === 'nucleic' ? 'Nucleic acid' : 'Protein'} · Chain ${id}`,
      range: kind === 'ligand' ? undefined : range,
      ligandCodes,
      sourceChainIds: kind === 'ligand' ? [id] : undefined,
      instanceCount: kind === 'ligand' ? uniqueResidues.size : undefined,
    });
  }

  const occurrences = new Map<string, { instances: Set<string>; chainIds: Set<string> }>();
  [...physicalResidues.values()].filter(residue => !residue.polymer && !coveredResidues.has(residue.physicalKey) && residue.residueName && !WATER_RESIDUES.has(residue.residueName.toUpperCase())).forEach((residue) => {
    const code = residue.residueName!.toUpperCase();
    const value = occurrences.get(code) ?? { instances: new Set<string>(), chainIds: new Set<string>() };
    value.instances.add(residue.physicalKey);
    value.chainIds.add(residue.chainId);
    occurrences.set(code, value);
  });
  for (const [code, occurrence] of occurrences) {
    let id = `ligand:${code}`;
    while (knownHints.has(id) || result.has(id)) id = `ligand:${id}`;
    result.set(id, {
      kind: 'ligand',
      label: `Ligand · ${code}`,
      ligandCodes: [code],
      sourceChainIds: [...occurrence.chainIds],
      instanceCount: occurrence.instances.size,
    });
  }
  for (const hint of result.values()) if (hint.kind === 'ligand') {
    hint.physicalChainIds = [...new Set(rows.filter(row => !physicalPolymers.has(atomResidueIdentityKey(row))
      && !isClaimed(row)
      && hint.sourceChainIds?.includes((chainNamespace === 'auth' ? row.authAsymId ?? row.labelAsymId : row.labelAsymId ?? row.authAsymId)!)
      && (!hint.ligandCodes?.length || hint.ligandCodes.includes(row.residueName)))
      .map(row => row.labelAsymId ?? row.authAsymId!))];
  }
  return result;
}

function inferChains(summary: AF3Summary, confidence: AF3Confidence | undefined, hints: Map<string, EntityHint>): ChainInfo[] {
  const ids = [...new Set([...(summary.chainIds ?? confidence?.tokenChainIds ?? []), ...hints.keys()])];
  if (ids.length === 0) {
    return [
      { id: 'A', label: 'Chain A', kind: 'unknown', color: CHAIN_COLORS[0] },
    ];
  }
  return ids.map((id, index) => {
    const hint = hints.get(id);
    return {
      id,
      label: hint?.label ?? `Chain ${id}`,
      kind: hint?.kind ?? 'unknown',
      range: hint?.range,
      ligandCodes: hint?.ligandCodes,
      sourceChainIds: hint?.sourceChainIds,
      modelChainIds: hint?.modelChainIds,
      instanceCount: hint?.instanceCount,
      color: CHAIN_COLORS[index % CHAIN_COLORS.length],
    };
  });
}

function parseJsonEntries(entries: TextEntry[]) {
  const parsed: JsonEntry[] = [];
  for (const entry of entries.filter((item) => JSON_EXT.test(item.path))) {
    try {
      const value: unknown = JSON.parse(entry.text);
      if (value && typeof value === 'object' && !Array.isArray(value)) parsed.push({ ...entry, value: value as Record<string, unknown> });
      if (Array.isArray(value)) {
        value.forEach((item) => {
          if (item && typeof item === 'object' && !Array.isArray(item)) parsed.push({ ...entry, value: item as Record<string, unknown> });
        });
      }
    } catch {
      // Unrelated or partial JSON should not prevent the structure from opening.
    }
  }
  return parsed;
}

export function parseEntries(entries: TextEntry[], sourceName: string): AF3Result {
  if (entries.length > MAX_IMPORTED_FILES || entries.some(entry => entry.path.length > MAX_ENTRY_NAME_LENGTH)) throw new Error('This import exceeds the 2,000-file or filename limit. Select a smaller result folder.');
  if (entries.some((entry) => COMPRESSED_AF3_EXT.test(entry.path))) {
    throw new Error('This AF3 result contains .zst-compressed files. Decompress them first, or regenerate the output without --compress_large_output_files.');
  }
  const jsonEntries = parseJsonEntries(entries);
  const templatePaths = referencedTemplatePaths(jsonEntries, entries);
  const allCifs = entries.filter((entry) => CIF_EXT.test(entry.path));
  const auxiliaryCifs = allCifs.filter((entry) => isAuxiliaryStructure(entry.path) || templatePaths.has(entry.path));
  const rawCifs = allCifs.filter((entry) => !isAuxiliaryStructure(entry.path) && !templatePaths.has(entry.path));
  const seenCif = new Set<string>();
  const sampleCopies = rawCifs.filter(entry => sampleIdentity(entry.path));
  const cifEntries = [...rawCifs]
    .sort((a, b) => Number(/seed[-_]?\d+.*sample[-_]?\d+/i.test(b.path)) - Number(/seed[-_]?\d+.*sample[-_]?\d+/i.test(a.path)) || b.path.split('/').length - a.path.split('/').length)
    .filter((entry) => {
      if (!sampleIdentity(entry.path) && !artifactIdentity(entry.path)?.index && sampleCopies.some(sample => sample.text === entry.text && sampleJobDirectory(sample.path) === directory(entry.path))) return false;
      if (seenCif.has(entry.path)) return false;
      seenCif.add(entry.path);
      return true;
    });
  if (cifEntries.length === 0) throw new Error('No .cif or .mmcif structure was found.');

  const summaries = jsonEntries
    .map((entry) => ({ ...entry, parsed: parseSummary(entry.value) }))
    .filter((entry): entry is JsonEntry & { parsed: AF3Summary } => Boolean(entry.parsed));
  const confidences = jsonEntries
    .map((entry) => ({ ...entry, parsed: parseConfidence(entry.value) }))
    .filter((entry): entry is JsonEntry & { parsed: AF3Confidence } => Boolean(entry.parsed));
  const csvRanks = rankingRows(entries);

  const predictions: Prediction[] = cifEntries.map((cif, index) => {
    const summaryEntry = closest(cif, summaries);
    const confidenceEntry = closest(cif, confidences);
    const parsedConfidence = confidenceEntry?.parsed;
    const cifTokens = parseCifTokens(cif.text, parsedConfidence?.tokenChainIds, parsedConfidence?.tokenResidueIds);
    if (cifTokens.residues.length > MAX_STRUCTURE_TOKENS) {
      throw new Error(`This structure exceeds the ${MAX_STRUCTURE_TOKENS.toLocaleString()}-token limit. Import a smaller result.`);
    }
    const expectedTokens = parsedConfidence?.pae?.length ?? parsedConfidence?.tokenChainIds?.length;
    const alignedTokens = !expectedTokens || expectedTokens === cifTokens.residues.length;
    let alignedResidues = alignedTokens ? cifTokens.residues : undefined;
    let alignedBFactors = cifTokens.bFactors;
    if (alignedResidues && parsedConfidence?.tokenResidueIds && parsedConfidence.tokenChainIds) {
      const order = parsedConfidence.tokenResidueIds.map((id, tokenIndex) => {
        const matching = cifTokens.residues.filter(residue => residue.chainId === parsedConfidence.tokenChainIds![tokenIndex] && residue.residueId === String(id));
        // Repeated ligand tokens cannot be resolved from a residue ID alone.
        if (matching.length === 1) return matching[0].tokenIndex;
        const positional = cifTokens.residues[tokenIndex];
        return positional?.chainId === parsedConfidence.tokenChainIds![tokenIndex] && positional.residueId === String(id) ? tokenIndex : -1;
      });
      if (order.length === cifTokens.residues.length && order.every(index => index >= 0) && new Set(order).size === order.length) {
        alignedResidues = order.map((index, tokenIndex) => ({ ...cifTokens.residues[index], tokenIndex }));
        alignedBFactors = order.map(index => cifTokens.bFactors[index]);
      } else alignedResidues = undefined;
    }
    const identity = cif.path.match(/seed[-_]?(\d+).*sample[-_]?(\d+)/i);
    // Ranking rows belong to the enclosing job, never another imported job
    // that happens to use the same seed/sample numbers.
    const jobDirectory = sampleJobDirectory(cif.path);
    const csvRank = identity && csvRanks.find(row => row.seed === identity[1] && row.sample === Number(identity[2]) && directory(row.path) === jobDirectory);
    const summaryPath = summaryEntry?.originalPath ?? summaryEntry?.path;
    const confidencePath = confidenceEntry?.originalPath ?? confidenceEntry?.path;
    const prediction: Prediction = {
      id: `${encodeURIComponent(sourceName).length <= 100 ? sourceName : 'import-' + Array.from(sha256(new TextEncoder().encode(sourceName)), byte => byte.toString(16).padStart(2,'0')).join('')}-${index}`,
      label: `Model ${index + 1}`,
      path: cif.path,
      cif: cif.text,
      sourceFiles: { structure: cif.originalPath ?? cif.path, summary: summaryPath, confidence: confidencePath, ranking: summaryEntry?.parsed.rankingScore == null ? csvRank?.source : undefined },
      proteinMetadata: jsonProteinMetadata(cif.text, inputsForPath(cif.path, jsonEntries)),
      seed: identity?.[1],
      sample: identity?.[2] === undefined ? undefined : Number(identity[2]),
      summary: { ...summaryEntry?.parsed, ...(summaryEntry?.parsed.rankingScore == null && csvRank ? { rankingScore: csvRank.score } : {}) },
      confidence: parsedConfidence || alignedTokens && cifTokens.residues.length ? {
        ...parsedConfidence,
        sources: {
          pae: parsedConfidence?.pae && confidenceEntry ? `${confidencePath} · ${confidenceEntry.value.pae ? 'pae' : confidenceEntry.value.full_pae ? 'full_pae' : 'predicted_aligned_error'}` : undefined,
          plddt: parsedConfidence?.tokenPlddts && confidenceEntry
            ? `${confidencePath} · ${confidenceEntry.value.token_plddts ? 'token_plddts' : 'tokenPlddts'}`
            : (parsedConfidence || isAlphaFoldGeneratedCif(cif.text)) && alignedResidues && alignedBFactors.every(Number.isFinite)
              ? `${cif.originalPath ?? cif.path} · _atom_site.B_iso_or_equiv → residue mean (AlphaFold confidence)` : undefined,
          ...(parsedConfidence?.contactProbs && confidenceEntry ? { contactProbs: `${confidencePath} · contact_probs` } : {}),
          ...(parsedConfidence?.atomPlddts && confidenceEntry ? { atomPlddts: `${confidencePath} · atom_plddts` } : {}),
        },
        tokenChainIds: parsedConfidence?.tokenChainIds ?? (alignedTokens ? cifTokens.residues.map((token) => token.chainId) : undefined),
        tokenResidues: alignedResidues,
        tokenPlddts: parsedConfidence?.tokenPlddts ?? ((parsedConfidence || isAlphaFoldGeneratedCif(cif.text)) && alignedResidues && alignedBFactors.every(Number.isFinite) ? alignedBFactors : undefined),
      } : undefined,
    };
    if (prediction.confidence && !confidenceDimensionsMatch(prediction.confidence)) throw new Error(`Confidence arrays have inconsistent token or atom counts in ${cif.path}. Import matching confidence files.`);
    return prediction;
  });

  predictions.sort((a, b) => (b.summary.rankingScore ?? -Infinity) - (a.summary.rankingScore ?? -Infinity));
  predictions.forEach((prediction, index) => { prediction.label = `Model ${index + 1}`; });

  const top = predictions[0];
  const notices: string[] = [];
  if (!top.confidence?.pae) notices.push('No PAE array was found; the structure is still available.');
  if (!top.confidence?.tokenPlddts?.length) notices.push('No AlphaFold pLDDT values were found; experimental B-factors are not interpreted as confidence.');
  const parsedJsonPaths = new Set(jsonEntries.map((entry) => entry.path));
  const invalidJsonCount = entries.filter((entry) => JSON_EXT.test(entry.path) && !parsedJsonPaths.has(entry.path)).length;
  if (invalidJsonCount > 0) notices.push(`${invalidJsonCount} JSON ${invalidJsonCount === 1 ? 'file was' : 'files were'} ignored because the content was not a supported object.`);
  const duplicateCount = rawCifs.length - cifEntries.length;
  if (duplicateCount) notices.push(`${duplicateCount} duplicate top-level structure ${duplicateCount === 1 ? 'copy was' : 'copies were'} removed.`);
  if (auxiliaryCifs.length) notices.push(`${auxiliaryCifs.length} auxiliary template structure ${auxiliaryCifs.length === 1 ? 'file was' : 'files were'} skipped.`);
  const inputsFor = (prediction: Prediction) => {
    return inputsForPath(prediction.path, jsonEntries);
  };
  const hints = predictionEntityHints(top, inputsFor(top));
  const inferred = cifEntityHints(top.cif, top.summary.chainIds ?? top.confidence?.tokenChainIds, hints);
  for (const [id, hint] of inferred) if (!hints.has(id)) hints.set(id, hint);

  // A comparison assumes that the same logical entities occur in every model.
  // Separate jobs with incompatible entity kinds must be opened separately.
  for (const prediction of predictions) {
    const localHints = predictionEntityHints(prediction, inputsFor(prediction));
    const observed = cifEntityHints(prediction.cif, prediction.summary.chainIds ?? prediction.confidence?.tokenChainIds, localHints);
    for (const [id, hint] of observed) if (!localHints.has(id)) localHints.set(id, hint);
    for (const [id, hint] of localHints) {
      if (hints.has(id) && hints.get(id)!.kind !== hint.kind) {
        throw new Error(`These jobs define chain ${id} as different entity types. Import each job separately.`);
      }
      if (!hints.has(id)) hints.set(id, hint);
      if (hint.kind === 'ligand') {
        const globalHint = hints.get(id)!;
        globalHint.modelChainIds = { ...globalHint.modelChainIds, [prediction.id]: hint.physicalChainIds ?? [] };
      }
    }
  }
  const result: AF3Result = {
    jobName: humanizeJobName(top.path),
    sourceName,
    predictions,
    artifacts: entries.map(entry => {
      const kind = templatePaths.has(entry.path) ? 'template' : artifactKind(entry.path);
      const sourcePath = entry.originalPath ?? entry.path;
      const prediction = predictions.find(model => model.path === entry.path);
      const used = prediction || predictions.some(model => model.sourceFiles?.summary === sourcePath || model.sourceFiles?.confidence === sourcePath || model.sourceFiles?.ranking?.startsWith(`${sourcePath} ·`));
      const basicInput = kind === 'input' && jsonEntries.some(json => json.path === entry.path && Array.isArray(json.value.sequences));
      return { path: sourcePath, kind, bytes: entry.bytes ?? new TextEncoder().encode(entry.text).length, status: used || basicInput ? 'used' as const : 'retained' as const,
        note: prediction ? 'Loaded prediction coordinates.' : basicInput ? 'Chain identities used; complete input retained locally.' : used ? 'Parsed metrics used; complete source retained locally.' : kind === 'structure' ? 'Duplicate top-level copy retained locally.' : 'Retained locally; no scientific analysis performed on this file.',
        ...(prediction ? {} : { content: entry.text, encoding: entry.encoding ?? 'utf8' as const }) };
    }),
    chains: inferChains(top.summary, top.confidence, hints),
    notices,
    isDemo: false,
  };
  if (result.chains.length > MAX_STRUCTURE_CHAINS) throw new Error(`This result exceeds the ${MAX_STRUCTURE_CHAINS}-chain limit. Import a smaller complex before saving.`);
  const usedMsaPaths = new Set(buildInputConditions(result.artifacts)?.entries.flatMap(input => input.entities.flatMap(entity => [entity.unpairedMsa,entity.pairedMsa].filter(msa=>msa.state==='available'||msa.state==='empty').map(msa=>msa.source))) ?? []);
  for (const file of result.artifacts ?? []) if (usedMsaPaths.has(file.path)) {
    file.status = 'used'; file.note = 'Alignment sequence counts used; complete source retained locally. No phylogenetic weighting or independent-evidence analysis.';
  }
  return result;
}

export type ParseFilesOptions = {
  onProgress?: (progress: ImportProgress) => void;
  chooseMode?: (manifest: ImportManifest) => Promise<ImportMode>;
};

function unzipArchive(bytes: Uint8Array, filter: (entry: UnzipFileInfo) => boolean) {
  return new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    try {
      unzip(bytes, { filter }, (error, data) => error ? reject(error) : resolve(data));
    } catch (error) {
      reject(error);
    }
  });
}

function shouldReportProgress(completed: number, total: number) {
  return completed === 1 || completed === total || completed % Math.max(1, Math.ceil(total / 20)) === 0;
}

function decodeInput(path: string, bytes: Uint8Array, budget: { remaining: number }): TextEntry {
  if (/\.npz$/i.test(path)) {
    budget.remaining -= bytes.length;
    if (budget.remaining < 0) throw new Error('Expanded input exceeds the 256 MiB limit.');
    return { path, text: base64Bytes(bytes), encoding: 'base64', bytes: bytes.length };
  }
  if (!COMPRESSED_AF3_EXT.test(path)) {
    budget.remaining -= bytes.length;
    if (budget.remaining < 0) throw new Error('Expanded input exceeds the 256 MiB limit.');
    return { path, text: strFromU8(bytes) };
  }
  const parts: string[] = [];
  const decoder = new TextDecoder();
  const stream = new Decompress((chunk, final) => {
    budget.remaining -= chunk.length;
    if (budget.remaining < 0) throw new Error('Expanded Zstandard input exceeds the 256 MiB limit.');
    parts.push(decoder.decode(chunk, { stream: !final }));
  });
  try { stream.push(bytes, true); }
  catch (cause) { throw new Error(`Cannot decompress ${path}: ${cause instanceof Error ? cause.message : 'invalid or unsupported Zstandard frame'}`); }
  return { path: path.replace(/\.zst$/i, ''), originalPath: path, text: parts.join('') };
}

async function archiveTemplatePaths(zipBytes: Uint8Array, archiveEntries: UnzipFileInfo[]) {
  // Inputs commonly contain large inline MSAs. Resolve roles within the same
  // expanded-input limit as the import, independently of the smaller ranking budget.
  let inputBytes = 0;
  const metadata = await unzipArchive(zipBytes, entry => {
    const path = normalizedArchivePath(entry.name).replace(/\.zst$/i, '');
    if (!JSON_EXT.test(path) || artifactKind(path) !== 'input') return false;
    inputBytes += entry.originalSize;
    if (inputBytes > MAX_RELEVANT_BYTES) throw new Error('Input JSON exceeds the 256 MiB limit. Import a smaller result folder.');
    return true;
  });
  const budget = { remaining: MAX_RELEVANT_BYTES };
  const inputs = Object.entries(metadata).map(([path, bytes]) => decodeInput(normalizedArchivePath(path), bytes, budget));
  return referencedTemplatePaths(parseJsonEntries(inputs), archiveEntries.map(entry => ({ path: normalizedArchivePath(entry.name) })));
}

export async function parseFiles(files: File[], options: ParseFilesOptions = {}): Promise<AF3Result> {
  const budget = { remaining: MAX_RELEVANT_BYTES };
  if (files.length === 0) throw new Error('Choose an AlphaFold 3 ZIP, folder, CIF, or JSON output.');
  if (files.length > MAX_IMPORTED_FILES) throw new Error('Choose at most 2,000 files per import.');
  const zip = files.find((file) => /\.zip$/i.test(file.name));
  if (zip && files.length !== 1) throw new Error('Choose one ZIP at a time, or extract the archives and import their result files together.');
  if (zip) {
    if (zip.size > MAX_ZIP_BYTES) throw new Error('This ZIP is larger than 256 MB. Extract it first, then choose the top model files or a smaller result folder.');
    options.onProgress?.({ stage: 'reading', title: 'Reading ZIP', detail: zip.name, completed: 0, total: zip.size, cancellable: true });
    const zipBytes = new Uint8Array(await zip.arrayBuffer());
    options.onProgress?.({ stage: 'examining', title: 'Checking ZIP contents', detail: 'Measuring expanded files before extraction', cancellable: true });
    const archiveEntries: UnzipFileInfo[] = [];
    await unzipArchive(zipBytes, (entry) => {
      archiveEntries.push(entry);
      if (archiveEntries.length > MAX_ARCHIVE_ENTRIES) throw new Error(`This ZIP contains more than ${MAX_ARCHIVE_ENTRIES.toLocaleString()} entries.`);
      if (entry.name.length > MAX_ENTRY_NAME_LENGTH) throw new Error('This ZIP contains an unusually long file name.');
      return false;
    });
    validateArchiveEntries(archiveEntries);
    // Read bounded ranking metadata before choosing a structure. Lexical seed
    // order is unrelated to ranking_score.
    let metadataBytes = 0;
    const metadata = await unzipArchive(zipBytes, entry => {
      const name = normalizedArchivePath(entry.name);
      if (!/summary_confidences?.*\.json(?:\.zst)?$|ranking.*\.csv(?:\.zst)?$/i.test(name) || entry.originalSize > 1024 * 1024 || metadataBytes + entry.originalSize > 8 * 1024 * 1024) return false;
      metadataBytes += entry.originalSize;
      return true;
    });
    const metadataEntries: TextEntry[] = [];
    const metadataBudget = { remaining: 8 * 1024 * 1024 };
    for (const [path, bytes] of Object.entries(metadata)) {
      if (metadataBudget.remaining <= 0) break;
      const allowance = Math.min(1024 * 1024, metadataBudget.remaining);
      const entryBudget = { remaining: allowance };
      try { metadataEntries.push(decodeInput(normalizedArchivePath(path), bytes, entryBudget)); }
      catch { /* Invalid or oversized metadata cannot establish a model rank. */ }
      finally { metadataBudget.remaining -= Math.min(allowance, allowance - entryBudget.remaining); }
    }
    const summaries = parseJsonEntries(metadataEntries).map(entry => ({ ...entry, parsed: parseSummary(entry.value) })).filter(entry => entry.parsed);
    const ranks = rankingRows(metadataEntries);
    const templatePaths = await archiveTemplatePaths(zipBytes, archiveEntries);
    const archivePaths = archiveEntries.map(entry => ({ path: normalizedArchivePath(entry.name) }));
    const candidates = archivePaths.map(entry => entry.path).filter(path => CIF_EXT.test(path.replace(/\.zst$/i, '')) && !isAuxiliaryStructure(path) && !templatePaths.has(path));
    const ranking = candidates.map(path => {
      const summary = closest({ path: path.replace(/\.zst$/i, ''), text: '' }, summaries)?.parsed;
      const identity = path.match(/seed[-_]?(\d+).*sample[-_]?(\d+)/i);
      const csv = identity && ranks.find(row => row.seed === identity[1] && row.sample === Number(identity[2]) && directory(row.path) === sampleJobDirectory(path));
      return { path, score: summary?.rankingScore ?? (csv ? csv.score : undefined) };
    }).sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
    const assessment = assessArchiveEntries(archiveEntries, zip.name, zip.size, ranking[0]?.path, templatePaths);
    const mode = options.chooseMode
      ? await options.chooseMode(assessment.manifest)
      : assessment.manifest.canOpenAll ? 'all' : 'top';
    if (mode === 'all' && !assessment.manifest.canOpenAll) throw new Error('All models exceed the current 256 MB in-memory import limit. Open the top model only.');
    // An unranked candidate may outrank every readable candidate. Bounds on
    // metadata loading must never silently turn a partial ranking into a winner.
    if (mode === 'top' && candidates.length > 1 && ranking.some(candidate => candidate.score === undefined)) throw new Error('Ranking metadata is incomplete or unavailable; choose all models or import the desired model files directly.');
    if (mode === 'top' && !assessment.manifest.canOpenTop) throw new Error('The top model exceeds the current 256 MB in-memory import limit.');
    const total = mode === 'top' ? assessment.topPaths.size : assessment.manifest.relevantEntryCount;
    options.onProgress?.({ stage: 'extracting', title: mode === 'top' ? 'Extracting top model' : 'Extracting result files', detail: `${total} selected files`, cancellable: true });
    const unzipped = await unzipArchive(zipBytes, (entry) => {
      const path = normalizedArchivePath(entry.name);
      return SUPPORTED_EXT.test(path) && (mode === 'all' || assessment.topPaths.has(path));
    });
    options.onProgress?.({ stage: 'extracting', title: mode === 'top' ? 'Top model extracted' : 'Result files extracted', detail: `${total} files ready to parse`, completed: total, total, cancellable: true });
    const rawEntries = Object.entries(unzipped);
    const entries: TextEntry[] = [];
    for (let index = 0; index < rawEntries.length; index += 1) {
      const [path, bytes] = rawEntries[index];
      if (shouldReportProgress(index + 1, rawEntries.length)) options.onProgress?.({ stage: 'parsing', title: 'Reading structure data', detail: path, completed: index + 1, total: rawEntries.length, cancellable: true });
      entries.push(decodeInput(path, bytes, budget));
    }
    options.onProgress?.({ stage: 'validating', title: 'Validating AlphaFold 3 result', detail: 'Matching structures with confidence files', cancellable: true });
    const result = parseEntries(entries, zip.name);
    const loadedPaths = new Set(result.artifacts?.map(file => file.path));
    for (const file of archiveEntries.filter(entry => isVisibleArchiveEntry(entry.name, entry.originalSize))) {
      const path = normalizedArchivePath(file.name);
      if (!loadedPaths.has(path)) result.artifacts?.push({ path, kind: templatePaths.has(path) ? 'template' : artifactKind(path), bytes: file.originalSize, status: 'unavailable', note: 'Not loaded in this import; original file required for analysis.' });
    }
    if (mode === 'top') result.notices.push('Opened the top-ranked model only. Other predictions in this result were not loaded.');
    if (assessment.ignoredFiles) result.notices.push(`${assessment.ignoredFiles} unrelated auxiliary ${assessment.ignoredFiles === 1 ? 'file was' : 'files were'} skipped during import.`);
    return result;
  }

  const supported = files.filter((file) => SUPPORTED_EXT.test(file.name));
  const totalBytes = supported.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_RELEVANT_BYTES) throw new Error('The selected structure and confidence files exceed 256 MB. Select only the top model files.');
  const entries: TextEntry[] = [];
  for (let index = 0; index < supported.length; index += 1) {
    const file = supported[index];
    if (shouldReportProgress(index + 1, supported.length)) options.onProgress?.({ stage: 'reading', title: 'Reading result files', detail: file.webkitRelativePath || file.name, completed: index + 1, total: supported.length, cancellable: true });
    entries.push(decodeInput(file.webkitRelativePath || file.name, new Uint8Array(await file.arrayBuffer()), budget));
  }
  options.onProgress?.({ stage: 'validating', title: 'Validating AlphaFold 3 result', detail: 'Matching structures with confidence files', cancellable: true });
  const result = parseEntries(entries, files[0].webkitRelativePath.split('/')[0] || files[0].name);
  for (const file of files.filter(file => !SUPPORTED_EXT.test(file.name))) {
    const path = file.webkitRelativePath || file.name;
    result.artifacts?.push({ path, kind: artifactKind(path), bytes: file.size, status: 'unavailable', note: 'Unsupported file; content was not loaded.' });
  }
  const ignoredFiles = files.length - supported.length;
  if (ignoredFiles) result.notices.push(`${ignoredFiles} unsupported ${ignoredFiles === 1 ? 'file was' : 'files were'} skipped during import.`);
  return result;
}
