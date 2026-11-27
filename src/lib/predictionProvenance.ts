import type { AF3Result, Prediction } from '../types/af3';
import { resultFingerprint } from './resultIdentity';

const outputCache = new WeakMap<Prediction, string>();
/** Matching loaded contents are copy candidates, not proof of a shared run. */
export function predictionProvenance(result: AF3Result) {
  const seeds = new Set(result.predictions.flatMap(p => p.seed === undefined || p.seed.trim() === '' ? [] : [p.seed]));
  const groups = new Map<string, string[]>();
  for (const p of result.predictions) {
    let key = outputCache.get(p);
    if (!key) {
      key = resultFingerprint({ jobName: '', sourceName: '', chains: [], notices: [], predictions: [{ id: '', label: '', path: '', cif: p.cif, summary: p.summary, confidence: p.confidence }] });
      outputCache.set(p, key);
    }
    groups.set(key, [...(groups.get(key) ?? []), p.id]);
  }
  return {
    recordCount: result.predictions.length,
    knownSeedCount: seeds.size,
    unknownSeedRecordCount: result.predictions.filter(p => p.seed === undefined || p.seed.trim() === '').length,
    knownSampleRecordCount: result.predictions.filter(p => p.sample !== undefined).length,
    duplicateOutputGroups: [...groups.values()].filter(ids => ids.length > 1),
  };
}
