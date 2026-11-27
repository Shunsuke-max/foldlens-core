import type { ChainInfo, ResidueRange, TokenResidue } from '../types/af3';
import { cifEntityMetadata } from './cifMetadata';
import {
  STRUCTURE_INDEX_SCHEMA_VERSION,
  type AtomRecord,
  type ChainRecord,
  type ResidueRecord,
  type StructureIndex,
} from '../types/structure';

type AtomSiteRow = {
  rowIndex: number;
  group: string;
  serial?: string;
  element: string;
  atomName: string;
  altLoc?: string;
  residueName: string;
  labelAsymId?: string;
  authAsymId?: string;
  entityId?: string;
  labelSeqId?: string;
  authSeqId?: string;
  insertionCode?: string;
  x: number;
  y: number;
  z: number;
  bFactor?: number;
};

type BuildOptions = {
  predictionId: string;
  cif: string;
  /** Full result chain metadata, including chains missing from this model. */
  chains?: ChainInfo[];
  tokenResidues?: TokenResidue[];
  /** Confidence/logical alias preferences; geometry uses full polymer chains when supplied. */
  preferredChainIds?: string[];
};

const missing = (value: string | undefined) => !value || value === '.' || value === '?' ? undefined : value;
const encodeKey = (value: string) => encodeURIComponent(value).replace(/%/g, '~');
const tupleKey = (...values: Array<string | number | undefined>) => values.map((value) => encodeKey(String(value ?? ''))).join('|');

function tokenizeCifRow(line: string) {
  const tokens: string[] = [];
  for (let i = 0; i < line.length;) {
    while (/\s/.test(line[i] ?? '') && i < line.length) i++;
    if (i >= line.length || line[i] === '#') break;
    const quote = line[i] === "'" || line[i] === '"' ? line[i++] : undefined;
    const start = i;
    if (quote) {
      while (i < line.length && !(line[i] === quote && (i + 1 === line.length || /\s/.test(line[i + 1])))) i++;
      tokens.push(line.slice(start, i));
      if (i < line.length) i++;
    } else {
      while (i < line.length && !/\s/.test(line[i])) i++;
      tokens.push(line.slice(start, i));
    }
  }
  return tokens;
}

export function atomSiteTable(cif: string) {
  const lines = cif.split(/\r?\n/);
  const ignorable = (line: string) => !line.trim() || line.trimStart().startsWith('#');
  const loopIndex = lines.findIndex((line, index) => {
    if (line.trim() !== 'loop_') return false;
    let next = index + 1;
    while (next < lines.length && ignorable(lines[next])) next++;
    return lines[next]?.trim().startsWith('_atom_site.');
  });
  if (loopIndex < 0) return { headers: [] as string[], rows: [] as string[][], startLine: 0, endLine: 0 };
  const headers: string[] = [];
  let lineIndex = loopIndex + 1;
  while (lineIndex < lines.length) {
    if (ignorable(lines[lineIndex])) { lineIndex++; continue; }
    if (!lines[lineIndex].trim().startsWith('_atom_site.')) break;
    headers.push(lines[lineIndex].trim().split(/\s+/)[0]);
    lineIndex++;
  }
  const startLine = lineIndex;
  const rows: string[][] = [];
  let pending: string[] = [];
  while (lineIndex < lines.length) {
    const line = lines[lineIndex].trim();
    if (ignorable(line)) { lineIndex++; continue; }
    if ((/^(?:loop_|stop_|data_|save_)/.test(line) || line.startsWith('_')) && pending.length === 0) break;
    pending.push(...tokenizeCifRow(line));
    while (headers.length > 0 && pending.length >= headers.length) {
      rows.push(pending.slice(0, headers.length));
      pending = pending.slice(headers.length);
    }
    lineIndex += 1;
  }
  return { headers, rows, startLine, endLine: lineIndex };
}

export function quoteCifToken(token: string) {
  if (token && !/[\s'"]/.test(token) && !/^[#_]/.test(token)) return token;
  return token.includes('"') ? `'${token}'` : `"${token}"`;
}

export function normalizeCifAtomLoop(cif: string, fillMissingAuthorIds = false) {
  const table = atomSiteTable(cif);
  if (!table.headers.length) return cif;
  const lines = cif.split(/\r?\n/);
  if (fillMissingAuthorIds) {
    // 3Dmol selects auth columns by column presence, not by each row's value.
    // Fill only its render buffer so picking uses our same row-wise fallback;
    // the original CIF and analysis identities remain untouched.
    for (const name of ['asym_id', 'seq_id', 'atom_id', 'comp_id']) {
      const author = table.headers.indexOf(`_atom_site.auth_${name}`), label = table.headers.indexOf(`_atom_site.label_${name}`);
      if (author < 0 || label < 0) continue;
      for (const row of table.rows) if (!missing(row[author]) && missing(row[label])) row[author] = row[label];
    }
  }
  // Pass arrays to concat; spreading atom rows into splice exceeds the engine's
  // argument limit for otherwise supported large structures.
  return lines.slice(0, table.startLine)
    .concat(table.rows.map(row => row.map(quoteCifToken).join(' ')), lines.slice(table.endLine)).join('\n');
}

export const normalizeViewerCif = (cif: string) => normalizeCifAtomLoop(cif, true);

export function parseAtomRows(cif: string, requireCoordinates = true): AtomSiteRow[] {
  const table = atomSiteTable(cif);
  const column = (name: string) => table.headers.indexOf(`_atom_site.${name}`);
  const columns = {
    group: column('group_PDB'), serial: column('id'), element: column('type_symbol'),
    labelAtom: column('label_atom_id'), authAtom: column('auth_atom_id'), altLoc: column('label_alt_id'),
    labelComp: column('label_comp_id'), authComp: column('auth_comp_id'),
    labelAsym: column('label_asym_id'), authAsym: column('auth_asym_id'), entity: column('label_entity_id'),
    labelSeq: column('label_seq_id'), authSeq: column('auth_seq_id'), insertion: column('pdbx_PDB_ins_code'),
    x: column('Cartn_x'), y: column('Cartn_y'), z: column('Cartn_z'),
  };
  const value = (row: string[], index: number) => index >= 0 ? missing(row[index]) : undefined;
  return table.rows.flatMap((row, rowIndex): AtomSiteRow[] => {
    const x = Number(value(row, columns.x));
    const y = Number(value(row, columns.y));
    const z = Number(value(row, columns.z));
    const labelAsymId = value(row, columns.labelAsym);
    const authAsymId = value(row, columns.authAsym);
    const labelSeqId = value(row, columns.labelSeq);
    const authSeqId = value(row, columns.authSeq);
    if ((requireCoordinates && ![x, y, z].every(Number.isFinite)) || (!labelAsymId && !authAsymId)) return [];
    return [{
      rowIndex,
      group: value(row, columns.group) ?? 'ATOM',
      serial: value(row, columns.serial),
      element: value(row, columns.element) ?? '',
      atomName: value(row, columns.authAtom) ?? value(row, columns.labelAtom) ?? '',
      altLoc: value(row, columns.altLoc),
      residueName: value(row, columns.authComp) ?? value(row, columns.labelComp) ?? 'UNK',
      labelAsymId,
      authAsymId,
      entityId: value(row, columns.entity),
      labelSeqId,
      authSeqId,
      insertionCode: value(row, columns.insertion),
      x, y, z,
      bFactor: column('B_iso_or_equiv') < 0 ? undefined : Number(value(row, column('B_iso_or_equiv'))),
    }];
  });
}

function appendMapValue<K>(map: Map<K, string[]>, key: K, value: string) {
  const values = map.get(key) ?? [];
  if (!values.includes(value)) values.push(value);
  map.set(key, values);
}

export function chooseChainNamespace(rows: ReadonlyArray<{ labelAsymId?: string; authAsymId?: string }>, expectedChainIds: string[]) {
  const expected = new Set(expectedChainIds);
  const labelHits = rows.reduce((count, row) => count + Number(Boolean(row.labelAsymId && expected.has(row.labelAsymId))), 0);
  const authHits = rows.reduce((count, row) => count + Number(Boolean(row.authAsymId && expected.has(row.authAsymId))), 0);
  // Identical chain names need no disambiguation; retain the label numbering
  // used by structural comparisons. Distinct names use the importer's auth tie-break.
  const distinctAuth = rows.some(row => row.authAsymId && row.authAsymId !== row.labelAsymId);
  return authHits > labelHits || authHits === labelHits && distinctAuth ? 'auth' as const : 'label' as const;
}

export type ChainNamespace = 'label' | 'auth';
export const coordinateChainId = (row: { labelAsymId?: string; authAsymId?: string }, namespace: ChainNamespace) =>
  namespace === 'auth' ? row.authAsymId ?? row.labelAsymId : row.labelAsymId ?? row.authAsymId;
export const coordinateSequenceId = (row: { labelSeqId?: string; authSeqId?: string }, namespace: ChainNamespace) =>
  namespace === 'auth' ? row.authSeqId ?? row.labelSeqId : row.labelSeqId ?? row.authSeqId;

/** Multiple physical label chains may share an author ID. Do not merge them. */
export function ambiguousCoordinateChains(rows: ReadonlyArray<{ labelAsymId?: string; authAsymId?: string }>, namespace: ChainNamespace) {
  const owners = new Map<string, Set<string>>();
  for (const row of rows) {
    const id = coordinateChainId(row, namespace), physical = row.labelAsymId ?? row.authAsymId;
    if (!id || !physical) continue;
    const values = owners.get(id) ?? new Set<string>();
    values.add(physical); owners.set(id, values);
  }
  return new Set([...owners].filter(([, values]) => values.size > 1).map(([id]) => id));
}

export function coordinateIdentityForAtom(index: StructureIndex, atom: AtomRecord) {
  if (atom.coordinateIdentity) return atom.coordinateIdentity;
  // Older callers can construct indexes without the original row metadata.
  const residue = index.residues.get(atom.residueKey)!;
  const chain = index.chains.get(residue.chainKey)!;
  return { labelAsymId: chain.labelAsymId, authAsymId: chain.authAsymId,
    labelSeqId: residue.labelSeqId, authSeqId: residue.authSeqId, insertionCode: residue.insertionCode };
}

function coordinateAtoms(index: StructureIndex) {
  return [...index.atoms.values()].map(atom => ({ atom, identity: coordinateIdentityForAtom(index, atom),
    polymer: !index.residues.get(atom.residueKey)!.isHetero }));
}

/** Geometry IDs bind to original rows, independently of confidence/logical aliases. */
export function coordinateChainAtomKeys(index: StructureIndex, namespace: ChainNamespace) {
  const atoms = coordinateAtoms(index);
  const ambiguous = ambiguousCoordinateChains(atoms.filter(row => row.polymer).map(row => row.identity), namespace);
  const lookup = new Map<string, string[]>();
  for (const { atom, identity } of atoms) {
    const chainId = coordinateChainId(identity, namespace);
    if (!chainId || ambiguous.has(chainId)) continue;
    const keys = lookup.get(chainId) ?? [];
    keys.push(atom.atomKey); lookup.set(chainId, keys);
  }
  return lookup;
}

/** Comparison correspondences refer to polymers, excluding free ligands sharing an author ID. */
export function coordinatePolymerChainAtomKeys(index: StructureIndex, namespace: ChainNamespace) {
  const lookup = new Map<string, string[]>();
  for (const [id, keys] of coordinateChainAtomKeys(index, namespace)) {
    const polymerKeys = keys.filter(key => isPolymerResidue(index.residues.get(index.atoms.get(key)!.residueKey)!));
    if (polymerKeys.length) lookup.set(id, polymerKeys);
  }
  return lookup;
}

/** The same coordinate identity join is used by selection, details and coloring. */
export function coordinateResidueLookup(index: StructureIndex, namespace: ChainNamespace) {
  const polymers = coordinateAtoms(index).filter(row => row.polymer);
  const ambiguous = ambiguousCoordinateChains(polymers.map(row => row.identity), namespace);
  const lookup = new Map<string, string[]>();
  for (const { atom, identity } of polymers) {
    const chainId = coordinateChainId(identity, namespace);
    const sequence = coordinateSequenceId(identity, namespace);
    if (!chainId || !sequence || ambiguous.has(chainId)) continue;
    appendMapValue(lookup, `${chainId}:${sequence}${identity.insertionCode ?? ''}`, atom.residueKey);
  }
  return lookup;
}

export function coordinateNamespaceForIndex(index: StructureIndex, chainIds: string[]) {
  if (index.coordinateNamespace) return index.coordinateNamespace;
  const rows = [...index.atoms.values()].map(atom => coordinateIdentityForAtom(index, atom));
  return chooseChainNamespace(rows, chainIds);
}

/** ATOM residues need a one-to-one token join; HETATM residues can be atomized. */
export function exactTokenResidueKey(index: StructureIndex, tokenIndex: number) {
  const keys = index.tokenToResidues.get(tokenIndex) ?? [];
  if (keys.length !== 1) return undefined;
  const residue = index.residues.get(keys[0]);
  if (!residue || !residue.isHetero && index.residueToTokens.get(keys[0])?.length !== 1) return undefined;
  return keys[0];
}

export function isPolymerResidue(residue: ResidueRecord) {
  return residue.isPolymer ?? !residue.isHetero;
}

function logicalIdsFor(row: AtomSiteRow, chains: ChainInfo[], namespace: 'label' | 'auth', polymer: boolean, predictionId: string) {
  const id = namespace === 'label' ? row.labelAsymId ?? row.authAsymId : row.authAsymId ?? row.labelAsymId;
  if (polymer) return chains.filter(chain => chain.kind !== 'ligand' && chain.id === id).map(chain => chain.id);
  const physical = row.labelAsymId ?? row.authAsymId!;
  const candidates = chains.filter(chain => chain.kind === 'ligand' && (!chain.ligandCodes?.length || chain.ligandCodes.includes(row.residueName)));
  const bound = candidates.filter(chain => chain.modelChainIds && Object.hasOwn(chain.modelChainIds, predictionId) && chain.modelChainIds[predictionId].includes(physical));
  if (bound.length) return bound.length === 1 ? [bound[0].id] : [];
  // Older sessions have no model bindings. Use an exact physical label first,
  // then a unique coordinate alias or CCD owner; never merge same-code entities.
  const legacy = candidates.filter(chain => chain.modelChainIds === undefined);
  const labels = legacy.filter(chain => chain.id === physical);
  if (labels.length) return labels.length === 1 ? [labels[0].id] : [];
  const aliases = legacy.filter(chain => chain.id === id || chain.sourceChainIds?.includes(id!));
  if (aliases.length) return aliases.length === 1 ? [aliases[0].id] : [];
  const codes = legacy.filter(chain => chain.ligandCodes?.includes(row.residueName));
  return codes.length === 1 ? [codes[0].id] : [];
}

function residueIdentity(row: AtomSiteRow) {
  const sequenceId = row.labelSeqId ?? row.authSeqId ?? row.serial ?? 'unknown';
  const sequenceKind = row.labelSeqId ? 'label' : row.authSeqId ? 'auth' : 'row';
  return { sequenceId, sequenceKind };
}

/** The same physical residue key is used even when one atom omits its entity ID. */
export function atomResidueIdentityKey(row: AtomSiteRow) {
  const identity = residueIdentity(row);
  return tupleKey(row.labelAsymId ?? row.authAsymId, identity.sequenceKind, identity.sequenceId, row.insertionCode, row.residueName);
}

/** Resolve entity evidence before filtering coordinates or assigning logical IDs. */
export function cifResidueMembership(cif: string, rows = parseAtomRows(cif, false)) {
  const metadata = cifEntityMetadata(cif);
  const residueEntities = new Map<string, Set<string>>();
  const residueLabels = new Map<string, Set<string>>();
  const polymerResidues = new Set<string>();
  for (const row of rows) {
    const key = atomResidueIdentityKey(row), ids = residueEntities.get(key) ?? new Set<string>();
    if (row.entityId) ids.add(row.entityId);
    residueEntities.set(key, ids);
    if (row.labelAsymId) {
      const labels = residueLabels.get(key) ?? new Set<string>();
      labels.add(row.labelAsymId); residueLabels.set(key, labels);
    }
    if (row.group !== 'HETATM') polymerResidues.add(key);
  }
  for (const [key, ids] of residueEntities) {
    const explicit = ids.size > 0;
    // A residue's explicit atom declarations take precedence over a chain fallback.
    if (!explicit) for (const label of residueLabels.get(key) ?? []) {
      for (const entity of metadata.labelEntities.get(label) ?? []) ids.add(entity);
    }
    // Conflicting struct_asym rows cannot establish a missing entity ID.
    if ((explicit || ids.size === 1) && [...ids].some(id => metadata.polymerKinds.has(id))) polymerResidues.add(key);
  }
  return { ...metadata, residueEntities, polymerResidues };
}

export function polymerResidueKeys(cif: string, rows = parseAtomRows(cif, false)) {
  return cifResidueMembership(cif, rows).polymerResidues;
}

function numericResidueId(residue: ResidueRecord) {
  const value = Number.parseInt(residue.authSeqId ?? residue.labelSeqId ?? '', 10);
  return Number.isFinite(value) ? value : undefined;
}

export function buildStructureIndex({ predictionId, cif, chains = [], tokenResidues = [], preferredChainIds = [] }: BuildOptions): StructureIndex {
  const allRows = parseAtomRows(cif, false);
  const rows = allRows.filter(row => [row.x, row.y, row.z].every(Number.isFinite));
  const polymers = polymerResidueKeys(cif, allRows);
  // Geometry uses the full result's polymer context, even when this model's
  // summary/confidence only covers a subset. Keep token/alias preferences below
  // separate: those IDs can use a different namespace from coordinate metrics.
  const polymerIds = chains.filter(chain => chain.kind !== 'ligand').map(chain => chain.id);
  const coordinateIds = polymerIds.length ? polymerIds
    : preferredChainIds.length ? preferredChainIds : tokenResidues.map(token => token.chainId);
  const declaredNamespaces = new Set(tokenResidues.flatMap(token => token.chainNamespace ? [token.chainNamespace] : []));
  const tokenNamespace = declaredNamespaces.size === 1 ? [...declaredNamespaces][0]
    : chooseChainNamespace(rows, tokenResidues.map(token => token.chainId));
  const chainNamespace = declaredNamespaces.size === 1 ? tokenNamespace : chooseChainNamespace(rows,
    preferredChainIds.length ? preferredChainIds : chains.length ? chains.flatMap(chain => [chain.id, ...(chain.sourceChainIds ?? [])]) : tokenResidues.map(token => token.chainId));
  const chainRecords = new Map<string, ChainRecord>();
  const residueRecords = new Map<string, ResidueRecord>();
  const atomRecords = new Map<string, AtomRecord>();
  const chainAliases = new Map<string, string[]>();
  const chainResidues = new Map<string, string[]>();
  const residueAtoms = new Map<string, string[]>();
  const viewerAtomLookup = new Map<string, string[]>();

  for (const row of rows) {
    const polymer = polymers.has(atomResidueIdentityKey(row));
    const canonicalAsymId = row.labelAsymId ?? row.authAsymId!;
    const chainKey = tupleKey(predictionId, 'chain', canonicalAsymId);
    const viewerChainId = row.authAsymId ?? row.labelAsymId!;
    if (!chainRecords.has(chainKey)) {
      chainRecords.set(chainKey, {
        chainKey, predictionId, entityId: row.entityId, labelAsymId: row.labelAsymId, authAsymId: row.authAsymId,
        displayId: row.authAsymId ?? row.labelAsymId!, viewerChainId, logicalChainIds: logicalIdsFor(row, chains, chainNamespace, polymer, predictionId),
      });
    }

    const identity = residueIdentity(row);
    const residueKey = tupleKey(predictionId, 'residue', canonicalAsymId, identity.sequenceKind, identity.sequenceId, row.insertionCode, row.residueName);
    if (!residueRecords.has(residueKey)) {
      const order = chainResidues.get(chainKey)?.length ?? 0;
      residueRecords.set(residueKey, {
        displayChainId: viewerChainId, logicalChainIds: logicalIdsFor(row, chains, chainNamespace, polymer, predictionId),
        residueKey, predictionId, chainKey, labelSeqId: row.labelSeqId, authSeqId: row.authSeqId,
        insertionCode: row.insertionCode, residueName: row.residueName,
        displayResidueId: row.authSeqId ?? row.labelSeqId ?? identity.sequenceId,
        isHetero: row.group.toUpperCase() === 'HETATM', isPolymer: polymer, order,
      });
      appendMapValue(chainResidues, chainKey, residueKey);
      for (const id of residueRecords.get(residueKey)!.logicalChainIds!) {
        const logical = chainRecords.get(chainKey)!.logicalChainIds;
        if (!logical.includes(id)) logical.push(id);
      }
    }

    const atomKey = tupleKey(predictionId, 'atom', canonicalAsymId, identity.sequenceKind, identity.sequenceId, row.insertionCode, row.residueName, row.atomName, row.altLoc, row.serial);
    if (!atomRecords.has(atomKey)) {
      atomRecords.set(atomKey, {
        coordinateIdentity: { labelAsymId: row.labelAsymId, authAsymId: row.authAsymId,
          labelSeqId: row.labelSeqId, authSeqId: row.authSeqId, insertionCode: row.insertionCode },
        atomKey, predictionId, residueKey, atomName: row.atomName, element: row.element,
        altLoc: row.altLoc, serial: row.serial, viewerSerial: row.rowIndex, x: row.x, y: row.y, z: row.z,
      });
      appendMapValue(residueAtoms, residueKey, atomKey);
      const residue = residueRecords.get(residueKey)!;
      for (const lookup of [
        tupleKey(viewerChainId, residue.displayResidueId, residue.insertionCode, row.atomName, row.rowIndex),
        tupleKey(viewerChainId, residue.displayResidueId, residue.insertionCode, row.atomName),
        tupleKey(viewerChainId, residue.displayResidueId, row.atomName, row.rowIndex),
        tupleKey(viewerChainId, residue.displayResidueId, row.atomName),
      ]) appendMapValue(viewerAtomLookup, lookup, atomKey);
    }
  }

  // Logical identifiers win over aliases in the other namespace. A swapped
  // label/auth ID must never make one logical chain refer to two polymers.
  for (const atom of atomRecords.values()) {
    const residue = residueRecords.get(atom.residueKey)!;
    const id = coordinateChainId(atom.coordinateIdentity!, chainNamespace);
    for (const alias of [id, ...residue.logicalChainIds!]) if (alias) appendMapValue(chainAliases, alias, residue.chainKey);
  }
  const primaryAliases = new Set(chainAliases.keys());
  for (const atom of atomRecords.values()) for (const alias of [atom.coordinateIdentity!.labelAsymId, atom.coordinateIdentity!.authAsymId]) {
    if (alias && !primaryAliases.has(alias)) appendMapValue(chainAliases, alias, residueRecords.get(atom.residueKey)!.chainKey);
  }
  // Confidence IDs can differ from geometry IDs. Index each original row in
  // both chain/sequence namespaces so missing values use the same fallback.
  const tokenIdentityLookup = new Map<string, string[]>();
  const chainNamespaces = new Set(tokenResidues.map(token => token.chainNamespace ?? tokenNamespace));
  for (const atom of atomRecords.values()) {
    const identity = atom.coordinateIdentity!;
    for (const chainNamespace of chainNamespaces) {
      const chainId = coordinateChainId(identity, chainNamespace);
      if (!chainId) continue;
      for (const sequenceNamespace of ['label', 'auth'] as const) {
        const sequence = coordinateSequenceId(identity, sequenceNamespace);
        if (sequence) appendMapValue(tokenIdentityLookup,
          tupleKey(chainNamespace, sequenceNamespace, chainId, `${sequence}${identity.insertionCode ?? ''}`), atom.residueKey);
      }
    }
  }
  const tokenMatches = (chainNamespace: ChainNamespace, sequenceNamespace: ChainNamespace, chainId: string, residueId: string) =>
    tokenIdentityLookup.get(tupleKey(chainNamespace, sequenceNamespace, chainId, residueId)) ?? [];
  const residueToTokens = new Map<string, number[]>();
  const tokenToResidues = new Map<number, string[]>();
  // Infer one sequence namespace per declared confidence chain, preserving
  // explicit per-token namespaces and keeping label/auth chain IDs separate.
  const tokenGroups = new Map<string, TokenResidue[]>();
  for (const token of tokenResidues) {
    const key = tupleKey(token.chainNamespace ?? tokenNamespace, token.chainId);
    const group = tokenGroups.get(key) ?? []; group.push(token); tokenGroups.set(key, group);
  }
  const sequenceNamespaces = new Map<string, ChainNamespace>();
  for (const [key, tokens] of tokenGroups) {
    const namespace = tokens[0].chainNamespace ?? tokenNamespace;
    const hits = (sequence: ChainNamespace) => tokens.filter(token => tokenMatches(namespace, sequence, token.chainId, token.residueId).length).length;
    sequenceNamespaces.set(key, hits('auth') > hits('label') ? 'auth' : 'label');
  }
  const seenTokens = new Set<number>(), duplicateTokens = new Set<number>();
  for (const token of tokenResidues) {
    if (seenTokens.has(token.tokenIndex)) duplicateTokens.add(token.tokenIndex);
    seenTokens.add(token.tokenIndex);
  }
  for (const token of tokenResidues) {
    if (duplicateTokens.has(token.tokenIndex)) continue;
    const namespace = token.chainNamespace ?? tokenNamespace;
    const sequenceNamespace = token.sequenceNamespace ?? sequenceNamespaces.get(tupleKey(namespace, token.chainId))!;
    const idCandidates = tokenMatches(namespace, sequenceNamespace, token.chainId, token.residueId);
    const heteroMatches = token.isHetero === undefined
      ? [...idCandidates]
      : [...idCandidates].filter((residueKey) => residueRecords.get(residueKey)?.isHetero === token.isHetero);
    const nameMatches = token.residueName
      ? heteroMatches.filter((residueKey) => residueRecords.get(residueKey)?.residueName === token.residueName)
      : [];
    // Residue ids are the stable bridge. Names are a disambiguator when they match,
    // but generic/imported placeholders such as "RES" must not sever the mapping.
    const candidateKeys = nameMatches.length ? nameMatches : heteroMatches;
    for (const residueKey of candidateKeys) {
      const tokenValues = residueToTokens.get(residueKey) ?? [];
      if (!tokenValues.includes(token.tokenIndex)) tokenValues.push(token.tokenIndex);
      residueToTokens.set(residueKey, tokenValues);
      appendMapValue(tokenToResidues, token.tokenIndex, residueKey);
    }
  }

  const logicalChainResidues = new Map(chains.map(chain => [chain.id, [] as string[]]));
  for (const residue of residueRecords.values()) {
    for (const id of residue.logicalChainIds ?? []) logicalChainResidues.get(id)?.push(residue.residueKey);
  }
  return {
    schemaVersion: STRUCTURE_INDEX_SCHEMA_VERSION,
    coordinateNamespace: coordinateIds.length ? chooseChainNamespace(rows, coordinateIds) : undefined,
    predictionId,
    chains: chainRecords,
    residues: residueRecords,
    atoms: atomRecords,
    chainAliases,
    chainResidues,
    logicalChainResidues,
    residueAtoms,
    residueToTokens,
    tokenToResidues,
    tokenResidues,
    viewerAtomLookup,
  };
}

export function resolveChainKey(index: StructureIndex, chainId: string) {
  const keys = index.chainAliases.get(chainId);
  if (keys?.length === 1) return keys[0];
  // Free ligands often reuse their polymer's author ID. A unique logical or
  // polymer owner is safe; two polymers sharing the ID remain ambiguous.
  const logical = keys?.filter(key => index.chains.get(key)?.logicalChainIds.includes(chainId)) ?? [];
  if (logical.length) return logical.length === 1 ? logical[0] : undefined;
  const polymers = keys?.filter(key => (index.chainResidues.get(key) ?? []).some(key => isPolymerResidue(index.residues.get(key)!))) ?? [];
  return polymers.length === 1 ? polymers[0] : undefined;
}

/** A logical polymer may occupy only part of a physical label chain. */
export function logicalChainResidueKeys(index: StructureIndex, chainId: string) {
  // A declared logical ID cannot make two physical author-ID owners unambiguous.
  const chainKey = resolveChainKey(index, chainId);
  if (!chainKey) return [];
  const declared = index.logicalChainResidues?.get(chainId);
  if (declared) return declared.filter(key => isPolymerResidue(index.residues.get(key)!));
  const chain = index.chains.get(chainKey)!;
  return (index.chainResidues.get(chainKey) ?? []).filter(key => {
    const residue = index.residues.get(key)!;
    const logical = residue.logicalChainIds ?? chain.logicalChainIds;
    return isPolymerResidue(residue) && (!chain.logicalChainIds.length || logical.includes(chainId));
  });
}

export function residuesForRange(index: StructureIndex, range: ResidueRange) {
  return logicalChainResidueKeys(index, range.chainId).filter((residueKey) => {
    const residue = index.residues.get(residueKey);
    const value = residue ? numericResidueId(residue) : undefined;
    return value !== undefined && value >= range.start && value <= range.end;
  });
}

export function residueKeysBetween(index: StructureIndex, chainKey: string, startResidueKey: string, endResidueKey: string) {
  const residues = index.chainResidues.get(chainKey) ?? [];
  const start = residues.indexOf(startResidueKey);
  const end = residues.indexOf(endResidueKey);
  if (start < 0 || end < 0) return [];
  return residues.slice(Math.min(start, end), Math.max(start, end) + 1);
}

export function findViewerAtom(index: StructureIndex, atom: { chain?: string; resi?: string | number; icode?: string; atom?: string; serial?: string | number }, requireUnambiguous = false) {
  if (atom.chain === undefined || atom.resi === undefined || !atom.atom) return undefined;
  const insertionExact = index.viewerAtomLookup.get(tupleKey(atom.chain, atom.resi, atom.icode, atom.atom, atom.serial)) ?? [];
  const insertionFallback = index.viewerAtomLookup.get(tupleKey(atom.chain, atom.resi, atom.icode, atom.atom)) ?? [];
  const exact = index.viewerAtomLookup.get(tupleKey(atom.chain, atom.resi, atom.atom, atom.serial)) ?? [];
  const fallback = index.viewerAtomLookup.get(tupleKey(atom.chain, atom.resi, atom.atom)) ?? [];
  if (requireUnambiguous) {
    const candidates = atom.serial !== undefined && (insertionExact.length || exact.length)
      ? insertionExact.length ? insertionExact : exact
      : atom.icode !== undefined ? insertionFallback : fallback;
    const residues = new Set(candidates.map(key => index.atoms.get(key)?.residueKey).filter(Boolean));
    return residues.size === 1 ? index.atoms.get(candidates[0]) : undefined;
  }
  return index.atoms.get((insertionExact.length ? insertionExact : insertionFallback.length ? insertionFallback : exact.length ? exact : fallback)[0]);
}
