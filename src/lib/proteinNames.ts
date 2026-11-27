import type { StructuralEnsembleComparison } from './structureComparison';

/** User-confirmed display metadata, scoped to both prediction and coordinate chain. */
export type ProteinNames = Record<string, Record<string, string>>;
export function validProteinNames(value: unknown): value is ProteinNames {
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  return record(value) && Object.keys(value).length <= 2000 && Object.entries(value).every(([id, chains]) => id.length <= 500 && record(chains) && Object.keys(chains).length <= 256 && Object.entries(chains).every(([chain, name]) => chain.length <= 100 && typeof name === 'string' && name.trim().length > 0 && name.length <= 100));
}

/** Transfer names only through established, unambiguous chain correspondence. */
export function assignProteinNames(current: ProteinNames, referenceId: string, updates: Record<string, string>, comparison: StructuralEnsembleComparison): ProteinNames {
  const next = { ...current };
  const apply = (id: string, chain: string, name: string) => {
    next[id] = { ...next[id] };
    if (name.trim()) next[id][chain] = name.trim().slice(0, 100);
    else delete next[id][chain];
  };
  for (const [chain, name] of Object.entries(updates)) {
    apply(referenceId, chain, name);
    for (const model of comparison.models) {
      if (model.predictionId === referenceId || !model.chainCorrespondence?.assessable || model.chainCorrespondence.ambiguous) continue;
      const mapped = model.chainCorrespondence.mapping.filter(m => m.referenceChainId === chain);
      if (mapped.length === 1) apply(model.predictionId, mapped[0].movingChainId, name);
    }
  }
  return next;
}
