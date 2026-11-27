import type { StructureIndex } from '../types/structure';
import { exactTokenResidueKey } from './structureIndex';

/** Atomized HETATM residues can own several tokens; every token still has one physical owner. */
export function mappedResidueTokens(index: StructureIndex, residueKeys: Iterable<string>) {
  const tokens = new Set<number>();
  for (const key of residueKeys) for (const token of index.residueToTokens.get(key) ?? []) {
    if (exactTokenResidueKey(index, token) === key) tokens.add(token);
  }
  return [...tokens].sort((a, b) => a - b);
}

export function residuePlddtSummary(index: StructureIndex, residueKeys: Iterable<string>, values: readonly number[] | undefined) {
  const valid = mappedResidueTokens(index, residueKeys).flatMap(token => {
    const value = values?.[token];
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? [value] : [];
  });
  if (!valid.length) return null;
  return { mean: valid.reduce((sum, value) => sum + value, 0) / valid.length,
    min: valid.reduce((a, b) => Math.min(a, b)), max: valid.reduce((a, b) => Math.max(a, b)), count: valid.length };
}
