import type { StructureIndex, SelectionSet, ViewerClickedAtom } from '../types/structure';
import { findViewerAtom, isPolymerResidue, resolveChainKey } from './structureIndex';
import { residueDisplayId, selectionToAtomKeys } from './structureSelection';

export function viewerResidueKey(index: StructureIndex, atom: ViewerClickedAtom) {
  return findViewerAtom(index, atom, true)?.residueKey;
}
export function residueIdentity(index: StructureIndex, residueKey: string, names: Record<string, string>, modelLabel: string, locale: 'en' | 'ja' = 'en') {
  const residue = index.residues.get(residueKey);
  const chain = residue && index.chains.get(residue.chainKey);
  if (!residue || !chain) return undefined;
  // Confirmed names use logical chain IDs. An alias in the other CIF namespace
  // may belong to a different logical chain, even when this chain has no name.
  const logicalIds = residue.logicalChainIds ?? chain.logicalChainIds;
  const nameIds = logicalIds.length ? logicalIds.filter(id => resolveChainKey(index, id) === chain.chainKey)
    : [residue.displayChainId, chain.viewerChainId, chain.displayId, chain.authAsymId, chain.labelAsymId].filter((id): id is string => {
      const owners = id ? index.chainAliases.get(id) : undefined;
      return owners?.length === 1 && owners[0] === chain.chainKey;
    });
  const matches = new Set(nameIds.flatMap(id => names[id] ? [names[id]] : []));
  const protein = matches.size === 1 ? [...matches][0] : isPolymerResidue(residue) ? (locale === 'ja' ? 'タンパク質名未設定' : 'Protein name not set') : (locale === 'ja' ? '構成要素' : 'Component');
  return `${protein} · ${locale === 'ja' ? '鎖' : 'Chain '}${residue.displayChainId ?? chain.displayId} · ${residue.residueName} ${residueDisplayId(residue)} · ${modelLabel}`;
}
export function selectedResidueIdentities(index: StructureIndex, selection: SelectionSet | null, names: Record<string, string>, modelLabel: string, locale: 'en' | 'ja' = 'en') {
  const keys = [...new Set(selectionToAtomKeys(index, selection).flatMap(key => {
    const atom = index.atoms.get(key); return atom ? [atom.residueKey] : [];
  }))];
  return { count: keys.length, labels: keys.slice(0, 4).flatMap(key => residueIdentity(index, key, names, modelLabel, locale) ?? []) };
}
