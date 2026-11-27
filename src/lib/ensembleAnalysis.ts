import type { AF3Result, Prediction } from '../types/af3';
import type { AlignmentAnchor, ContactModelObservation, InspectableContact, EnsembleAnalysisFacts, PairwiseRmsdEntry, ResidueVariability } from '../types/ensemble';
import type { SelectionSet, StructureIndex } from '../types/structure';
import { analyzeInterfaceContacts, type InterfaceContactAnalysis } from './interfaceContacts';
import { selectionToAtomKeys } from './structureSelection';
import { coordinateNamespaceForIndex, coordinateResidueLookup } from './structureIndex';
import {
  backboneMap, compareOne, median, predictionCoordinateFingerprint, resolvePartialChainCorrespondence,
  type AtomRow, type ChainCorrespondence, type StructuralEnsembleComparison,
} from './structureComparison';

export const CONTACT_DEFINITION = 'Polymer ATOM heavy-atom contact ≤ 5 Å; primary alternate conformer' as const;
export const ENSEMBLE_INTERPRETATION = 'Prediction agreement is not molecular dynamics or experimental validation; duplicate coordinates do not establish independent evidence.' as const;

export type EnsembleAnalysis = {
  anchor: AlignmentAnchor;
  anchorLabel: string;
  comparison: StructuralEnsembleComparison;
  pairwise: PairwiseRmsdEntry[];
  variability: ResidueVariability[];
  contacts: InspectableContact[];
  interfaceChains?: [string, string];
  facts: EnsembleAnalysisFacts;
};

type Prepared = { prediction: Prediction; backbone: Map<string, AtomRow>; contacts: Map<string, InterfaceContactAnalysis> };
const preparedCache = new WeakMap<AF3Result, { signature: string; cifs: string[]; entries: Prepared[] }>();
function prepare(result: AF3Result, chainIds: string[]) {
  const signature = chainIds.join('\0');
  const cached = preparedCache.get(result);
  if (cached?.signature === signature && cached.cifs.length === result.predictions.length && cached.cifs.every((cif, i) => cif === result.predictions[i].cif)) return cached.entries;
  const pairs = chainIds.flatMap(a => chainIds.filter(b => b !== a).map(b => [a, b] as [string, string]));
  const entries = result.predictions.map(prediction => ({ prediction, backbone: backboneMap(prediction.cif, chainIds).byResidue, contacts: analyzeInterfaceContacts(prediction.cif, pairs, undefined, chainIds) }));
  preparedCache.set(result, { signature, cifs: result.predictions.map(p => p.cif), entries });
  return entries;
}

export function alignmentAnchorLabel(anchor: AlignmentAnchor) {
  return anchor.kind === 'global' ? 'Whole structure' : anchor.kind === 'chain' ? `Chain ${anchor.chainId}` : `Current selection · ${anchor.residueKeys.length} residues (captured)`;
}

function identity(backbone: Map<string, AtomRow>): ChainCorrespondence {
  return { assessable: true, ambiguous: false, reason: 'Reference identity mapping.', candidateCount: 1, matchedResidues: backbone.size,
    mapping: [...new Set([...backbone.values()].map(p => p.chainId))].map(id => ({ referenceChainId: id, movingChainId: id })) };
}
function correspondence(reference: Prepared, moving: Prepared, chainIds: string[]) {
  if (reference.prediction.id === moving.prediction.id) return identity(reference.backbone);
  const resolved = resolvePartialChainCorrespondence(reference.backbone, moving.backbone, chainIds);
  return resolved.ambiguous ? { ...resolved, assessable: false, reason: 'Ambiguous equivalent-chain correspondence; residue-specific ensemble analysis is unavailable.' } : resolved;
}
function mapKey(key: string, mapping: ChainCorrespondence['mapping']) {
  const split = key.indexOf(':');
  const chain = mapping.find(m => m.referenceChainId === key.slice(0, split))?.movingChainId;
  return chain ? `${chain}:${key.slice(split + 1)}` : undefined;
}
function anchorKeys(anchor: AlignmentAnchor, reference: Prepared) {
  if (anchor.kind === 'global') return undefined;
  if (anchor.kind === 'chain') return new Set([...reference.backbone.keys()].filter(key => key.startsWith(`${anchor.chainId}:`)));
  return new Set(anchor.predictionId === reference.prediction.id ? anchor.residueKeys : []);
}
function contactFor(prepared: Prepared, pair?: [string, string]) {
  return pair ? prepared.contacts.get(`${pair[0]}\0${pair[1]}`) : undefined;
}
function mappedPair(pair: [string, string] | undefined, mapping: ChainCorrespondence) {
  if (!pair || !mapping.assessable) return undefined;
  const ids = pair.map(id => mapping.mapping.find(m => m.referenceChainId === id)?.movingChainId);
  return ids.every(Boolean) ? ids as [string, string] : undefined;
}
function contactKeys(contact?: InterfaceContactAnalysis) {
  return new Set(contact?.signature.flatMap(signature => {
    const [a, b] = signature.split('|');
    return [`${contact.chainA}:${a}`, `${contact.chainB}:${b}`];
  }) ?? []);
}

/** Evaluation uses the union of contacting residues in both members, restricted to matched residues.
 * The union (rather than a directional reference-only interface) makes pairwise entries symmetric.
 */
function comparePrepared(a: Prepared, b: Prepared, chainIds: string[], mapping: ChainCorrespondence, fitKeys?: Set<string>, pair?: [string, string], transformed = false) {
  const ca = contactFor(a, pair);
  const cb = contactFor(b, mappedPair(pair, mapping));
  const interfaceKeys = contactKeys(ca);
  const reverse = mapping.mapping.map(m => ({ referenceChainId: m.movingChainId, movingChainId: m.referenceChainId }));
  contactKeys(cb).forEach(key => { const mapped = mapKey(key, reverse); if (mapped) interfaceKeys.add(mapped); });
  return compareOne(a.prediction, b.prediction, chainIds, [], pair, transformed, { anchorKeys: fitKeys, correspondence: mapping, interfaceKeys, rejectDegenerate: true });
}

function residueLookup(index: StructureIndex, chainIds: string[]) {
  return coordinateResidueLookup(index, coordinateNamespaceForIndex(index, chainIds));
}

/** Resolve a UI selection via StructureIndex; never infer identity from a token offset or bare number. */
export function captureAlignmentSelection(index: StructureIndex, selection: SelectionSet | null, reference: Prediction, chainIds: string[]): AlignmentAnchor {
  const backbone = backboneMap(reference.cif, chainIds).byResidue;
  const residues = new Set(selectionToAtomKeys(index, selection).map(key => index.atoms.get(key)?.residueKey));
  const lookup = residueLookup(index, chainIds);
  const residueKeys = [...backbone.keys()].filter(key => {
    const matches = lookup.get(key) ?? [];
    return matches.length === 1 && residues.has(matches[0]);
  });
  return { kind: 'selection', predictionId: reference.id, residueKeys };
}

/** Keep a captured anchor across reference changes only if every selected identity maps safely. */
export function remapAlignmentAnchor(anchor: AlignmentAnchor, comparison: StructuralEnsembleComparison, nextId: string): AlignmentAnchor {
  if (anchor.kind === 'global') return anchor;
  const model = comparison.models.find(m => m.predictionId === nextId);
  const mapping = model?.chainCorrespondence;
  if (!mapping?.assessable || mapping.ambiguous) return anchor.kind === 'selection' ? { ...anchor, residueKeys: [] } : { kind: 'selection', predictionId: nextId, residueKeys: [] };
  if (anchor.kind === 'chain') {
    const chainId = mapping.mapping.find(m => m.referenceChainId === anchor.chainId)?.movingChainId;
    return chainId ? { kind: 'chain', chainId } : { kind: 'selection', predictionId: nextId, residueKeys: [] };
  }
  const residueKeys = anchor.residueKeys.map(key => mapKey(key, mapping.mapping));
  return { kind: 'selection', predictionId: nextId, residueKeys: residueKeys.every(Boolean) ? residueKeys as string[] : [] };
}

/** Keep an explicitly chosen interface attached to its chains when the reference changes. */
export function remapEnsembleInterface(pair: [string, string], comparison: StructuralEnsembleComparison, nextId: string): [string, string] | undefined {
  const mapping = comparison.models.find(m => m.predictionId === nextId)?.chainCorrespondence;
  if (!mapping?.assessable || mapping.ambiguous) return undefined;
  return mappedPair(pair, mapping);
}

export function buildEnsembleAnalysis(result: AF3Result, reference: Prediction, anchor: AlignmentAnchor = { kind: 'global' }, interfaceChains?: [string, string]): EnsembleAnalysis {
  const chainIds = result.chains.filter(c => c.kind !== 'ligand').map(c => c.id);
  const entries = prepare(result, chainIds);
  const ref = entries.find(e => e.prediction.id === reference.id);
  if (!ref) throw new Error('Ensemble reference does not belong to the loaded result.');
  const fitKeys = anchorKeys(anchor, ref);
  const correspondences = new Map(entries.map(e => [e.prediction.id, correspondence(ref, e, chainIds)]));
  const models = entries.map(e => comparePrepared(ref, e, chainIds, correspondences.get(e.prediction.id)!, fitKeys, interfaceChains, e !== ref));
  const nonReference = models.filter(m => m.predictionId !== reference.id);
  const aligned = models.filter(m => m.transform);
  const distinctCount = new Set(entries.map(e => predictionCoordinateFingerprint(e.prediction, chainIds)).filter(Boolean)).size;
  const comparison: StructuralEnsembleComparison = {
    referencePredictionId: reference.id, referenceLabel: reference.label, predictionCount: entries.length,
    independentCoordinateSetCount: distinctCount, assessable: aligned.length > 1 && distinctCount > 1,
    reason: `${aligned.length}/${entries.length} predictions aligned by ${alignmentAnchorLabel(anchor)}. ${distinctCount < entries.length ? 'Repeated coordinates are included in descriptive counts; their provenance/independence is not established.' : 'Distinct coordinates do not establish independent evidence.'}`,
    interfaceLabel: interfaceChains?.join('–'), models, consensusCount: aligned.filter(m => m.included).length,
    medianGlobalRmsd: median(nonReference.map(m => m.globalRmsd)), medianInterfaceRmsd: median(nonReference.map(m => m.interfaceRmsd)), medianContactJaccard: median(nonReference.map(m => m.contactJaccard)),
  };
  const pairwise: PairwiseRmsdEntry[] = [];
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    const a = entries[i], b = entries[j];
    const toA = correspondences.get(a.prediction.id)!;
    const keysA = fitKeys ? new Set([...fitKeys].flatMap(key => { const k = mapKey(key, toA.mapping); return k ? [k] : []; })) : undefined;
    const toB = correspondences.get(b.prediction.id)!;
    // Anchored comparisons retain the reference's declared chain identity across every pair.
    const pairMapping = anchor.kind === 'global' ? correspondence(a, b, chainIds) : {
      ...toA, assessable: toA.assessable && toB.assessable,
      mapping: toA.mapping.flatMap(ma => {
        const mb = toB.mapping.find(m => m.referenceChainId === ma.referenceChainId);
        return mb ? [{ referenceChainId: ma.movingChainId, movingChainId: mb.movingChainId }] : [];
      }),
      reason: !toA.assessable ? toA.reason : toB.reason,
    };
    const model = comparePrepared(a, b, chainIds, pairMapping, toA.assessable ? keysA : fitKeys ? new Set() : undefined, mappedPair(interfaceChains, toA));
    pairwise.push({ predictionAId: a.prediction.id, predictionBId: b.prediction.id, anchorRmsd: model.anchorRmsd ?? null, globalRmsd: model.globalRmsd, interfaceRmsd: model.interfaceRmsd, matchedResidues: model.alignedResidues, anchorResidues: model.anchorResidues ?? 0, reason: model.transform ? `${model.alignedResidues} matched residues; ${model.anchorResidues} anchor residues. Interface: union of contacting residues.` : model.reason });
  }
  const coordinates = new Map<string, Array<{ x: number; y: number; z: number }>>();
  aligned.forEach(model => model.alignedCoordinates?.forEach(p => coordinates.set(p.key, [...(coordinates.get(p.key) ?? []), p])));
  const variability: ResidueVariability[] = [...ref.backbone].map(([key, p]) => {
    const points = coordinates.get(key) ?? [];
    const mean = points.reduce((s, p) => ({ x: s.x + p.x / points.length, y: s.y + p.y / points.length, z: s.z + p.z / points.length }), { x: 0, y: 0, z: 0 });
    const value = points.length >= 2 ? Math.sqrt(points.reduce((s, p) => s + (p.x-mean.x)**2 + (p.y-mean.y)**2 + (p.z-mean.z)**2, 0) / points.length) : null;
    return { key, chainId: p.chainId, residueId: p.residueId, residueNumber: p.residueNumber!, variability: value, modelCount: points.length };
  }).sort((a,b) => a.chainId.localeCompare(b.chainId) || a.residueNumber-b.residueNumber || a.residueId.localeCompare(b.residueId));

  // Contacts do not require a rigid fit. They require an unambiguous correspondence and
  // heavy-atom observations of BOTH queried residues in that model. Missing != non-contact.
  const contactModels = entries.map(e => {
    const map = correspondences.get(e.prediction.id)!;
    const pair = mappedPair(interfaceChains, map);
    const contact = contactFor(e, pair);
    return { predictionId: e.prediction.id, map, contact };
  });
  const signatures = new Set(contactModels.flatMap(({ map, contact }) => contact?.available && map.assessable && !map.ambiguous ? contact.signature : []));
  const contacts: InspectableContact[] = interfaceChains ? [...signatures].flatMap(signature => {
    const [residueA, residueB] = signature.split('|');
    const models: ContactModelObservation[] = contactModels.map(({ predictionId, map, contact }) => {
      if (!map.assessable || map.ambiguous) return { predictionId, state: 'unassessable', reason: map.reason };
      if (!contact?.available) return { predictionId, state: 'unassessable', reason: 'Mapped interface heavy-atom coordinates unavailable.' };
      if (!contact.availableResidueIdsA.includes(residueA) || !contact.availableResidueIdsB.includes(residueB)) return { predictionId, state: 'unassessable', reason: 'One or both queried residues lack heavy-atom coordinates.' };
      return { predictionId, state: contact.signature.includes(signature) ? 'present' : 'absent', reason: contact.signature.includes(signature) ? 'Contact observed using the declared definition.' : 'Both residues assessed; no contact under the declared definition.' };
    });
    const eligible = models.filter(m => m.state !== 'unassessable');
    const observedCount = models.filter(m => m.state === 'present').length;
    return eligible.length ? [{ chainA: interfaceChains[0], residueA, chainB: interfaceChains[1], residueB, observedCount, assessableModelCount: eligible.length, fraction: observedCount / eligible.length, models }] : [];
  }).sort((a,b) => b.fraction-a.fraction || b.observedCount-a.observedCount || a.residueA.localeCompare(b.residueA, undefined, {numeric:true}) || a.residueB.localeCompare(b.residueB, undefined, {numeric:true})) : [];
  // Preserve the existing derived-facts boundary: model inspection states stay local.
  const contactFacts = contacts.map(({ models: _models, ...counts }) => counts);
  const facts: EnsembleAnalysisFacts = {
    referencePredictionId: reference.id,
    alignmentAnchor: anchor.kind === 'selection' ? { kind: anchor.kind, residueCount: anchor.residueKeys.length } : anchor,
    predictionCount: entries.length, assessablePredictionCount: aligned.length, distinctCoordinatePredictionCount: distinctCount,
    medianAnchorRmsd: median(nonReference.map(m => m.anchorRmsd ?? null)), medianGlobalRmsd: comparison.medianGlobalRmsd,
    medianInterfaceRmsd: comparison.medianInterfaceRmsd, medianContactJaccard: comparison.medianContactJaccard,
    highVariabilityRegions: variabilityRegions(variability).slice(0,8), strongestContactPersistence: contactFacts.slice(0,8),
    lowestRecurrentContactPersistence: [...contactFacts].filter(c => c.observedCount >= 2).sort((a,b) => a.fraction-b.fraction || a.observedCount-b.observedCount).slice(0,8),
    contactDefinition: CONTACT_DEFINITION, interpretation: ENSEMBLE_INTERPRETATION,
  };
  return { anchor, anchorLabel: alignmentAnchorLabel(anchor), comparison, pairwise, variability, contacts, interfaceChains, facts };
}

/** Continuous descriptive ranking, not a biological or AF3 confidence threshold. */
export function variabilityRegions(residues: ResidueVariability[]) {
  const regions: EnsembleAnalysisFacts['highVariabilityRegions'] = [];
  const eligible = residues.filter((r): r is ResidueVariability & { variability: number } => r.variability !== null && Number.isFinite(r.variability));
  const cutoff = median(eligible.map(r => r.variability)) ?? Infinity;
  for (const r of eligible.filter(r => r.variability > cutoff).sort((a,b) => a.chainId.localeCompare(b.chainId) || a.residueNumber-b.residueNumber)) {
    const last = regions.at(-1);
    if (last && last.chainId === r.chainId && last.end+1 === r.residueNumber) {
      const length = last.end-last.start+1;
      last.meanVariability = (last.meanVariability*length+r.variability)/(length+1);
      last.end = r.residueNumber; last.minModelCount = Math.min(last.minModelCount,r.modelCount);
    } else regions.push({ chainId:r.chainId, start:r.residueNumber,end:r.residueNumber,meanVariability:r.variability,minModelCount:r.modelCount });
  }
  return regions.sort((a,b) => b.meanVariability-a.meanVariability);
}

/** Exact StructureIndex identities for plot/contact actions, including insertion codes. */
export function ensembleResidueTargets(index: StructureIndex, keys: string[], reference: Prediction, chainIds: string[]) {
  const backbone = backboneMap(reference.cif, chainIds).byResidue;
  const lookup = residueLookup(index, chainIds);
  return keys.flatMap(key => {
    const p = backbone.get(key);
    if (!p) return [];
    const matches = lookup.get(key) ?? [];
    return matches.length === 1 ? [{kind:'residue' as const,predictionId:reference.id,residueKey:matches[0]}] : [];
  });
}
