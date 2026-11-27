import type { AF3Result } from '../types/af3';
import type { InspectableContact } from '../types/ensemble';
import type { EnsembleAnalysis } from './ensembleAnalysis';
import { parseContactAtoms } from './interfaceContacts';
import { buildStructureIndex, coordinateNamespaceForIndex, coordinateResidueLookup } from './structureIndex';

/** Display aid, not a calibrated scientific classification or a changed contact cutoff. */
export const CONTACT_BOUNDARY_MARGIN = 0.5;
export function nearContactCutoff(distance: number | null | undefined) {
  return distance != null && Math.abs(distance - 5) <= CONTACT_BOUNDARY_MARGIN;
}
const cache = new WeakMap<EnsembleAnalysis, Map<InspectableContact, InspectableContact>>();
type ContactCoordinates = {
  residues: Map<string, ReturnType<typeof parseContactAtoms>>;
  tokens: Map<string, number>;
};
const atomCache = new WeakMap<AF3Result, Map<string, ContactCoordinates>>();
const finite = (value: number | undefined, max = Infinity) => value !== undefined && Number.isFinite(value) && value >= 0 && value <= max ? value : null;

/** No alignment transform is needed for intramodel distance. Reuse declared chain correspondence. */
export function inspectContactDetails(result: AF3Result, ensemble: EnsembleAnalysis, contact: InspectableContact): InspectableContact {
  let cached = cache.get(ensemble);
  if (!cached) { cached = new Map(); cache.set(ensemble, cached); }
  const existing = cached.get(contact);
  if (existing) return existing;
  let prepared = atomCache.get(result);
  if (!prepared) { prepared = new Map(); atomCache.set(result, prepared); }
  const detailed = { ...contact, models: contact.models.map(observation => {
    const prediction = result.predictions.find(p => p.id === observation.predictionId);
    const correspondence = ensemble.comparison.models.find(m => m.predictionId === observation.predictionId)?.chainCorrespondence;
    const detail = { distance: null as number | null, mappedResidues: null as [string, string] | null,
      paeBOnA: null as number | null, paeAOnB: null as number | null, plddtA: null as number | null, plddtB: null as number | null,
      confidenceReason: 'Residue correspondence unavailable.' };
    if (!prediction || !correspondence?.assessable || correspondence.ambiguous) return { ...observation, detail };
    const chainA = correspondence.mapping.find(m => m.referenceChainId === contact.chainA)?.movingChainId;
    const chainB = correspondence.mapping.find(m => m.referenceChainId === contact.chainB)?.movingChainId;
    if (!chainA || !chainB) return { ...observation, detail };
    detail.mappedResidues = [`${chainA}:${contact.residueA}`, `${chainB}:${contact.residueB}`];
    let coordinates = prepared!.get(prediction.id);
    if (!coordinates) {
      const chainIds = result.chains.filter(c => c.kind !== 'ligand').map(c => c.id);
      const residues: ContactCoordinates['residues'] = new Map();
      for (const atom of parseContactAtoms(prediction.cif, chainIds)) {
        const key = `${atom.chainId}:${atom.residueId}`;
        const group = residues.get(key) ?? []; group.push(atom); residues.set(key, group);
      }
      const confidenceTokens = prediction.confidence?.tokenResidues ?? [];
      const tokenCounts = new Map<number, number>();
      for (const token of confidenceTokens) tokenCounts.set(token.tokenIndex, (tokenCounts.get(token.tokenIndex) ?? 0) + 1);
      // Contact observations here contain polymer atoms only. Older confidence
      // files omit isHetero; do not let a same-numbered ligand shadow a polymer.
      const index = buildStructureIndex({ predictionId: prediction.id, cif: prediction.cif,
        tokenResidues: confidenceTokens.map(token => ({ ...token, isHetero: token.isHetero ?? false })), preferredChainIds: chainIds });
      const candidates = coordinateResidueLookup(index, coordinateNamespaceForIndex(index, chainIds));
      const tokens = new Map<string, number>();
      for (const [key, keys] of candidates) {
        if (keys.length !== 1) continue;
        const matches = index.residueToTokens.get(keys[0]) ?? [];
        if (matches.length !== 1 || index.tokenToResidues.get(matches[0])?.length !== 1) continue;
        if (tokenCounts.get(matches[0]) !== 1) continue;
        tokens.set(key, matches[0]);
      }
      coordinates = { residues, tokens };
      prepared!.set(prediction.id, coordinates);
    }
    const [a, b] = detail.mappedResidues.map(key => coordinates.residues.get(key) ?? []);
    if (observation.state !== 'unassessable' && a.length && b.length) {
      let min = Infinity;
      for (const first of a) for (const second of b) min = Math.min(min, Math.hypot(first.x-second.x, first.y-second.y, first.z-second.z));
      detail.distance = finite(min);
    }
    // Coordinate and confidence numbering can differ independently of chain names.
    // Join their exact physical residue identities, never bare residue numbers.
    const [ta, tb] = detail.mappedResidues.map(key => coordinates.tokens.get(key));
    detail.plddtA = ta === undefined ? null : finite(prediction.confidence?.tokenPlddts?.[ta], 100);
    detail.plddtB = tb === undefined ? null : finite(prediction.confidence?.tokenPlddts?.[tb], 100);
    if (ta !== undefined && tb !== undefined) {
      detail.paeBOnA = finite(prediction.confidence?.pae?.[ta]?.[tb]);
      detail.paeAOnB = finite(prediction.confidence?.pae?.[tb]?.[ta]);
    }
    detail.confidenceReason = ta === undefined || tb === undefined ? 'Exact confidence token identity missing or ambiguous; no positional fallback.'
      : [detail.paeBOnA, detail.paeAOnB, detail.plddtA, detail.plddtB].some(v => v === null) ? 'Some PAE or token pLDDT values are unavailable.' : 'Exact confidence token identities; directional PAE and token pLDDT.';
    return { ...observation, detail };
  }) };
  cached.set(contact, detailed);
  return detailed;
}
