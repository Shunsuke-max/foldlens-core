import { selectionAxisIndices, tokenSetSelection } from './pae';
import type { ResidueRange, Selection } from '../types/af3';
import {
  SELECTION_SCHEMA_VERSION,
  type SelectionSet,
  type SelectionTarget,
  type StructureClickGranularity,
  type StructureIndex,
  type ViewerAtomSelection,
  type ViewerClickedAtom,
} from '../types/structure';
import { isPolymerResidue, exactTokenResidueKey, findViewerAtom, logicalChainResidueKeys, residueKeysBetween, residuesForRange } from './structureIndex';
import { mappedResidueTokens } from './structureConfidence';

export type SelectionAction =
  | { type: 'replace'; selection: SelectionSet }
  | { type: 'add'; targets: SelectionTarget[] }
  | { type: 'remove'; targets: SelectionTarget[] }
  | { type: 'rename'; name?: string }
  | { type: 'clear' };

let selectionSequence = 0;

export function selectionTargetKey(target: SelectionTarget) {
  if (target.kind === 'chain') return `${target.predictionId}:chain:${target.chainKey}`;
  if (target.kind === 'residueRange') return `${target.predictionId}:range:${target.chainKey}:${target.startResidueKey}:${target.endResidueKey}`;
  if (target.kind === 'atom') return `${target.predictionId}:atom:${target.atomKey}`;
  return `${target.predictionId}:${target.kind}:${target.residueKey}`;
}

function uniqueTargets(targets: SelectionTarget[]) {
  return [...new Map(targets.map((target) => [selectionTargetKey(target), target])).values()];
}

export function createSelectionSet(targets: SelectionTarget[], name?: string, id?: string): SelectionSet {
  selectionSequence += 1;
  return {
    schemaVersion: SELECTION_SCHEMA_VERSION,
    id: id ?? `selection-${selectionSequence}`,
    name,
    targets: uniqueTargets(targets),
  };
}

export function selectionReducer(state: SelectionSet | null, action: SelectionAction): SelectionSet | null {
  if (action.type === 'clear') return null;
  if (action.type === 'replace') return { ...action.selection, targets: uniqueTargets(action.selection.targets) };
  if (!state) {
    if (action.type === 'add') return createSelectionSet(action.targets);
    return null;
  }
  if (action.type === 'rename') return { ...state, name: action.name };
  if (action.type === 'add') return { ...state, targets: uniqueTargets([...state.targets, ...action.targets]) };
  const removed = new Set(action.targets.map(selectionTargetKey));
  const targets = state.targets.filter((target) => !removed.has(selectionTargetKey(target)));
  return targets.length ? { ...state, targets } : null;
}

function targetResidueKeys(index: StructureIndex, target: SelectionTarget) {
  if (target.predictionId !== index.predictionId) return [];
  if (target.kind === 'chain') return index.chainResidues.get(target.chainKey) ?? [];
  if (target.kind === 'residue' || target.kind === 'ligandInstance') return index.residues.has(target.residueKey) ? [target.residueKey] : [];
  if (target.kind === 'residueRange') return residueKeysBetween(index, target.chainKey, target.startResidueKey, target.endResidueKey);
  const atom = index.atoms.get(target.atomKey);
  return atom ? [atom.residueKey] : [];
}

export function selectionToAtomKeys(index: StructureIndex, selection: SelectionSet | null | undefined) {
  if (!selection) return [];
  const keys = new Set<string>();
  for (const target of selection.targets) {
    if (target.predictionId !== index.predictionId) continue;
    if (target.kind === 'atom') {
      if (index.atoms.has(target.atomKey)) keys.add(target.atomKey);
      continue;
    }
    for (const residueKey of targetResidueKeys(index, target)) {
      for (const atomKey of index.residueAtoms.get(residueKey) ?? []) keys.add(atomKey);
    }
  }
  return [...keys];
}

function targetViewerSelector(index: StructureIndex, target: SelectionTarget): ViewerAtomSelection | undefined {
  if (target.predictionId !== index.predictionId) return undefined;
  const keys = target.kind === 'atom' ? [target.atomKey] : targetResidueKeys(index, target).flatMap(key => index.residueAtoms.get(key) ?? []);
  const serial = keys.flatMap(key => {
    const value = index.atoms.get(key)?.viewerSerial;
    return value === undefined ? [] : [value];
  });
  // 3Dmol does not support `icode` as a selection property. Its zero-based
  // atom serial identifies insertion codes and alternate locations exactly.
  return serial.length ? { serial } : undefined;
}

export function selectionToViewerSelector(index: StructureIndex, selection: SelectionSet | null, viewerModelIndex = 0): ViewerAtomSelection | undefined {
  if (!selection) return undefined;
  const selectors = selection.targets.map((target) => targetViewerSelector(index, target)).filter((value): value is ViewerAtomSelection => Boolean(value));
  if (!selectors.length) return undefined;
  return selectors.length === 1 ? { model: viewerModelIndex, ...selectors[0] } : { model: viewerModelIndex, or: selectors };
}

export function selectionToTokenIndices(index: StructureIndex, selection: SelectionSet | null) {
  if (!selection) return [];
  return mappedResidueTokens(index, selection.targets.flatMap(target => targetResidueKeys(index, target)));
}

export function selectionToPaeSelection(index: StructureIndex, selection: SelectionSet | null): Selection {
  const tokens = selectionToTokenIndices(index, selection);
  if (!tokens.length) return null;
  return tokenSetSelection(tokens);
}

export function chainTargetFromId(index: StructureIndex, chainId: string): SelectionTarget | undefined {
  const residues = logicalChainResidueKeys(index, chainId);
  const chainKey = residues.length ? index.residues.get(residues[0])!.chainKey : undefined;
  // Preserve compact whole-chain targets only when they contain exactly this ID.
  return chainKey && residues.every(key => index.residues.get(key)!.chainKey === chainKey)
    && index.chainResidues.get(chainKey)?.length === residues.length
    ? { kind: 'chain', predictionId: index.predictionId, chainKey } : undefined;
}

export function chainTargetsFromId(index: StructureIndex, chainId: string) {
  const whole = chainTargetFromId(index, chainId);
  return whole ? [whole] : residueTargetsFromKeys(index, logicalChainResidueKeys(index, chainId));
}

export function ligandInstanceTargets(index: StructureIndex, logicalLigandId: string) {
  const targets: SelectionTarget[] = [];
  for (const residue of index.residues.values()) {
    const chain = index.chains.get(residue.chainKey);
    if (isPolymerResidue(residue) || !(residue.logicalChainIds ?? chain?.logicalChainIds)?.includes(logicalLigandId)) continue;
    targets.push({ kind: 'ligandInstance', predictionId: index.predictionId, residueKey: residue.residueKey });
  }
  return targets;
}

export function paeSelectionForChainPair(index: StructureIndex, firstChainKey: string, secondChainKey: string): Selection {
  return paeSelectionForResiduePair(index, index.chainResidues.get(firstChainKey) ?? [], index.chainResidues.get(secondChainKey) ?? []);
}

export function paeSelectionForResiduePair(index: StructureIndex, firstResidues: string[], secondResidues: string[]): Selection {
  const tokensForResidues = (residueKeys: string[]) => {
    const tokens = new Set<number>();
    for (const residueKey of residueKeys) {
      for (const token of index.residueToTokens.get(residueKey) ?? []) {
        if (exactTokenResidueKey(index, token) === residueKey) tokens.add(token);
      }
    }
    return [...tokens].sort((a, b) => a - b);
  };
  const first = tokensForResidues(firstResidues);
  const second = tokensForResidues(secondResidues);
  if (!first.length || !second.length) return null;
  return tokenSetSelection(first, second);
}

export function residueTargetsFromKeys(index: StructureIndex, residueKeys: string[]) {
  const byChain = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const residueKey of residueKeys) {
    const residue = index.residues.get(residueKey);
    if (!residue || seen.has(residueKey)) continue;
    seen.add(residueKey);
    const values = byChain.get(residue.chainKey) ?? [];
    values.push(residueKey);
    byChain.set(residue.chainKey, values);
  }
  const targets: SelectionTarget[] = [];
  for (const [chainKey, keys] of byChain) {
    const ordered = [...keys].sort((a, b) => index.residues.get(a)!.order - index.residues.get(b)!.order);
    const groups: string[][] = [];
    for (const residueKey of ordered) {
      const current = groups.at(-1);
      const previous = current?.at(-1);
      if (!previous || index.residues.get(residueKey)!.order === index.residues.get(previous)!.order + 1) {
        if (current) current.push(residueKey); else groups.push([residueKey]);
      } else groups.push([residueKey]);
    }
    for (const group of groups) {
      targets.push(group.length === 1
        ? { kind: 'residue', predictionId: index.predictionId, residueKey: group[0] }
        : { kind: 'residueRange', predictionId: index.predictionId, chainKey, startResidueKey: group[0], endResidueKey: group.at(-1)! });
    }
  }
  return targets;
}

export function selectionSetFromPae(index: StructureIndex, selection: Selection) {
  if (!selection) return null;
  const residueKeys = new Set<string>();
  const tokenCount = [...index.tokenToResidues.keys()].reduce((max, token) => Math.max(max, token + 1), 0);
  for (const token of selectionAxisIndices(selection, 'x', tokenCount)) {
    const key = exactTokenResidueKey(index, token);
    if (key) residueKeys.add(key);
  }
  for (const token of selectionAxisIndices(selection, 'y', tokenCount)) {
    const key = exactTokenResidueKey(index, token);
    if (key) residueKeys.add(key);
  }
  const targets = residueTargetsFromKeys(index, [...residueKeys]);
  return targets.length ? createSelectionSet(targets, 'PAE selection') : null;
}

export function selectionSetFromResidueRanges(index: StructureIndex, ranges: ResidueRange[], name?: string) {
  const targets: SelectionTarget[] = [];
  for (const range of ranges) {
    const residues = residuesForRange(index, range);
    if (!residues.length) continue;
    const chainKey = index.residues.get(residues[0])!.chainKey;
    targets.push(residues.length === 1
      ? { kind: 'residue', predictionId: index.predictionId, residueKey: residues[0] }
      : { kind: 'residueRange', predictionId: index.predictionId, chainKey, startResidueKey: residues[0], endResidueKey: residues.at(-1)! });
  }
  return targets.length ? createSelectionSet(targets, name) : null;
}

/** Confidence-derived ranges use the confidence file's residue namespace. */
export function selectionSetFromTokenResidueRanges(index: StructureIndex, ranges: ResidueRange[]) {
  const keys = new Set<string>();
  for (const range of ranges) {
    const tokens = index.tokenResidues?.filter(token => token.chainId === range.chainId) ?? [];
    if (!tokens.length) {
      for (const key of residuesForRange(index, range)) keys.add(key);
      continue;
    }
    for (const token of tokens) {
      if (token.residueNumber === undefined || token.residueNumber < range.start || token.residueNumber > range.end) continue;
      const key = exactTokenResidueKey(index, token.tokenIndex);
      if (key) keys.add(key);
    }
  }
  const targets = residueTargetsFromKeys(index, [...keys]);
  return targets.length ? createSelectionSet(targets) : null;
}

export function targetFromClickedAtom(index: StructureIndex, clicked: ViewerClickedAtom, granularity: StructureClickGranularity = 'residue'): SelectionTarget | undefined {
  const atom = findViewerAtom(index, clicked);
  if (!atom) return undefined;
  if (granularity === 'atom') return { kind: 'atom', predictionId: index.predictionId, atomKey: atom.atomKey };
  const residue = index.residues.get(atom.residueKey);
  if (!residue) return undefined;
  return !isPolymerResidue(residue)
    ? { kind: 'ligandInstance', predictionId: index.predictionId, residueKey: residue.residueKey }
    : { kind: 'residue', predictionId: index.predictionId, residueKey: residue.residueKey };
}

export function residueDisplayId(residue: { displayResidueId: string; insertionCode?: string }) {
  return `${residue.displayResidueId}${residue.insertionCode ?? ''}`;
}

export function targetFromResidueKeys(index: StructureIndex, startResidueKey: string, endResidueKey = startResidueKey): SelectionTarget | undefined {
  const start = index.residues.get(startResidueKey);
  const end = index.residues.get(endResidueKey);
  if (!start || !end || start.chainKey !== end.chainKey) return undefined;
  if (start.residueKey === end.residueKey) {
    return !isPolymerResidue(start)
      ? { kind: 'ligandInstance', predictionId: index.predictionId, residueKey: start.residueKey }
      : { kind: 'residue', predictionId: index.predictionId, residueKey: start.residueKey };
  }
  return {
    kind: 'residueRange', predictionId: index.predictionId, chainKey: start.chainKey,
    startResidueKey: start.residueKey, endResidueKey: end.residueKey,
  };
}

export function atomTargetFromKey(index: StructureIndex, atomKey: string): SelectionTarget | undefined {
  const atom = index.atoms.get(atomKey);
  return atom ? { kind: 'atom', predictionId: index.predictionId, atomKey: atom.atomKey } : undefined;
}

export function sanitizeSelectionSet(index: StructureIndex, selection: SelectionSet | null | undefined) {
  if (!selection) return null;
  const targets = selection.targets.filter((target) => targetResidueKeys(index, target).length > 0);
  return targets.length ? { ...selection, targets } : null;
}

export function formatStructureSelection(index: StructureIndex, selection: SelectionSet | null) {
  if (!selection?.targets.length) return undefined;
  const labels = selection.targets.map((target) => {
    if (target.kind === 'chain') {
      const chain = index.chains.get(target.chainKey);
      return chain && [...new Set((index.chainResidues.get(target.chainKey) ?? []).map(key => index.residues.get(key)!.displayChainId ?? chain.displayId))].join('/') || chain?.displayId;
    }
    if (target.kind === 'atom') {
      const atom = index.atoms.get(target.atomKey);
      const residue = atom && index.residues.get(atom.residueKey);
      const chain = residue && index.chains.get(residue.chainKey);
      return atom && residue && chain ? `${residue.displayChainId ?? chain.displayId}:${residueDisplayId(residue)}:${atom.atomName}` : undefined;
    }
    const residues = targetResidueKeys(index, target).map((key) => index.residues.get(key)).filter((value) => Boolean(value));
    const first = residues[0];
    const last = residues.at(-1);
    const chain = first && index.chains.get(first.chainKey);
    if (!first || !last || !chain) return undefined;
    const prefix = target.kind === 'ligandInstance' ? `${first.residueName} · ` : '';
    const firstId = first.displayChainId ?? chain.displayId, lastId = last.displayChainId ?? chain.displayId;
    return `${prefix}${firstId}:${residueDisplayId(first)}${first.residueKey === last.residueKey ? '' : `–${firstId === lastId ? '' : `${lastId}:`}${residueDisplayId(last)}`}`;
  }).filter((value): value is string => Boolean(value));
  return labels.join(' × ') || undefined;
}
