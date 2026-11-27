import type { Prediction } from '../types/af3';
import { buildStructureIndex, chooseChainNamespace, coordinateChainId, coordinateIdentityForAtom, coordinateResidueLookup, coordinateSequenceId, exactTokenResidueKey, parseAtomRows } from './structureIndex';
import { parseContactAtoms, type InterfaceContactAnalysis } from './interfaceContacts';

export type ContactEvidenceRow = {
  residueA: string; residueB: string;
  coordinateContact: boolean | null; minimumHeavyAtomDistance: number | null;
  contactProbability: number | null; reverseContactProbability: number | null;
  paeBOnA: number | null; paeAOnB: number | null;
  plddtA: number | null; plddtB: number | null;
  plddtLevel: 'atom_mean' | 'token_mean';
};
export type ContactEvidence = {
  version: 1;
  tokenPairCount: number; mappedTokenPairCount: number;
  coordinateContactTokenPairCount: number; probabilityAssessedCount: number;
  meanProbabilityOnCoordinateContacts: number | null;
  samples: ContactEvidenceRow[];
  samplePolicy: string;
  sources: { coordinates: string; pae: string | null; contactProbability: string | null; plddt: string | null };
};
const finite = (value: unknown, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null;
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const coordinateIndices = new WeakMap<Prediction, {
  cif: string;
  tokens: NonNullable<Prediction['confidence']>['tokenResidues'];
  ids: string[] | undefined;
  rows: ReturnType<typeof parseAtomRows>;
  structure: ReturnType<typeof buildStructureIndex>;
}>();

function coordinatesFor(prediction: Prediction) {
  const tokens = prediction.confidence?.tokenResidues, ids = prediction.confidence?.tokenChainIds;
  const cached = coordinateIndices.get(prediction);
  if (cached && cached.cif === prediction.cif && cached.tokens === tokens && cached.ids === ids) return cached;
  const value = { cif: prediction.cif, tokens, ids, rows: parseAtomRows(prediction.cif),
    structure: buildStructureIndex({ predictionId: prediction.id, cif: prediction.cif, tokenResidues: tokens, preferredChainIds: ids }) };
  coordinateIndices.set(prediction, value);
  return value;
}

/** Joint observations, never a composite binding score. All counts precede sampling. */
export function buildContactEvidence(prediction: Prediction, chainA: string, chainB: string, contacts: InterfaceContactAnalysis | undefined, sampleLimit = 8, selectedResidueKeys: string[] = []): ContactEvidence {
  const confidence = prediction.confidence;
  const ids = confidence?.tokenChainIds ?? [];
  const tokens = confidence?.tokenResidues ?? [];
  const indicesA = ids.flatMap((id, index) => id === chainA ? [index] : []);
  const indicesB = ids.flatMap((id, index) => id === chainB ? [index] : []);
  const { rows: atomRows, structure } = coordinatesFor(prediction);
  const contactNamespace = contacts?.coordinateNamespace ?? chooseChainNamespace(atomRows, [...new Set(ids)]);
  const coordinateKeys = new Map<string, Map<string, { chainId: string; residueId: string }>>();
  const coordinateLookup = coordinateResidueLookup(structure, contactNamespace);
  for (const atom of structure.atoms.values()) {
    if (structure.residues.get(atom.residueKey)!.isHetero) continue;
    const identity = coordinateIdentityForAtom(structure, atom);
    const chainId = coordinateChainId(identity, contactNamespace), sequence = coordinateSequenceId(identity, contactNamespace);
    if (!chainId || !sequence) continue;
    const residueId = `${sequence}${identity.insertionCode ?? ''}`;
    if (coordinateLookup.get(`${chainId}:${residueId}`)?.length !== 1) continue;
    const keys = coordinateKeys.get(atom.residueKey) ?? new Map();
    keys.set(JSON.stringify([chainId, residueId]), { chainId, residueId }); coordinateKeys.set(atom.residueKey, keys);
  }
  const mappedResidue = (index: number) => {
    const token = tokens[index];
    if (!token || token.tokenIndex !== index || token.chainId !== ids[index] || token.isHetero) return null;
    const declared = confidence?.tokenResidueIds?.[index];
    if (declared !== undefined && String(declared) !== token.residueId) return null;
    const key = exactTokenResidueKey(structure, index);
    if (!key) return { id: token.residueId, key: null, coordinateId: null };
    const keys = coordinateKeys.get(key);
    const coordinate = keys?.size === 1 ? keys.values().next().value : undefined;
    return { id: token.residueId, key,
      coordinateId: coordinate?.chainId === token.chainId ? coordinate.residueId : null };
  };
  const mappedResidues = ids.map((_, index) => mappedResidue(index));
  const signature = new Set(contacts?.signature ?? []);
  const availableA = new Set(contacts?.availableResidueIdsA ?? []), availableB = new Set(contacts?.availableResidueIdsB ?? []);
  const atomValues = confidence?.atomPlddts;
  const atomChains = confidence?.atomChainIds;
  const atomMapping = Boolean(atomValues?.length && atomValues.length === atomRows.length && atomChains?.length === atomRows.length
    && atomRows.every((row, index) => row.rowIndex === index && (row.labelAsymId === atomChains![index] || row.authAsymId === atomChains![index])));
  const residueScores = new Map<string, number[]>();
  if (atomMapping) for (const atom of structure.atoms.values()) {
    const row = atomRows[atom.viewerSerial!];
    if (!row || row.group !== 'ATOM') continue;
    const value = finite(atomValues![row.rowIndex], 100);
    if (value === null) continue;
    const values = residueScores.get(atom.residueKey) ?? [];
    values.push(value); residueScores.set(atom.residueKey, values);
  }
  const score = (index: number, residue: ReturnType<typeof mappedResidue>) => atomMapping && residue
    ? mean(residue.key ? residueScores.get(residue.key) ?? [] : []) : finite(confidence?.tokenPlddts?.[index], 100);
  type Candidate = { indexA: number; indexB: number; coordinateA: string | null; coordinateB: string | null; row: ContactEvidenceRow };
  const candidates = new Map<string, Candidate>();
  const selected = new Set(selectedResidueKeys);
  const selectedPairs: Candidate[] = [];
  const highProbability: Candidate[] = [], uncertainContacts: Candidate[] = [], lowProbabilityContacts: Candidate[] = [];
  const keep = (list: Candidate[], candidate: Candidate, order: (a: Candidate, b: Candidate) => number) => {
    list.push(candidate); list.sort(order); if (list.length > sampleLimit) list.pop();
  };
  let mappedTokenPairCount = 0, coordinateContactTokenPairCount = 0, probabilityAssessedCount = 0;
  let probabilitySum = 0, contactProbabilityCount = 0;
  for (const a of indicesA) for (const b of indicesB) {
    const residueA = mappedResidues[a], residueB = mappedResidues[b];
    const coordinateMapped = contacts?.available && residueA?.coordinateId && residueB?.coordinateId && availableA.has(residueA.coordinateId) && availableB.has(residueB.coordinateId);
    const coordinateContact = coordinateMapped ? signature.has(`${residueA!.coordinateId}|${residueB!.coordinateId}`) : null;
    const probability = finite(confidence?.contactProbs?.[a]?.[b], 1);
    if (probability !== null) probabilityAssessedCount++;
    if (coordinateMapped) mappedTokenPairCount++;
    if (coordinateContact) { coordinateContactTokenPairCount++; if (probability !== null) { probabilitySum += probability; contactProbabilityCount++; } }
    if (!residueA || !residueB) continue;
    const selectedPair = selected.has(`${chainA}:${residueA.coordinateId ?? residueA.id}`) && selected.has(`${chainB}:${residueB.coordinateId ?? residueB.id}`);
    const highProbabilityCandidate = probability !== null && (highProbability.length < sampleLimit || probability > (highProbability.at(-1)?.row.contactProbability ?? -1));
    if (!selectedPair && !coordinateContact && !highProbabilityCandidate) continue;
    const row: ContactEvidenceRow = { residueA: residueA.coordinateId ?? residueA.id, residueB: residueB.coordinateId ?? residueB.id, coordinateContact, minimumHeavyAtomDistance: null,
      contactProbability: probability, reverseContactProbability: finite(confidence?.contactProbs?.[b]?.[a], 1),
      paeBOnA: finite(confidence?.pae?.[a]?.[b], Number.MAX_VALUE), paeAOnB: finite(confidence?.pae?.[b]?.[a], Number.MAX_VALUE),
      plddtA: score(a, residueA), plddtB: score(b, residueB), plddtLevel: atomMapping ? 'atom_mean' : 'token_mean' };
    const candidate = { indexA: a, indexB: b, coordinateA: residueA.coordinateId, coordinateB: residueB.coordinateId, row };
    if (selectedPair && selectedPairs.length < sampleLimit) selectedPairs.push(candidate);
    if (highProbabilityCandidate) keep(highProbability, candidate, (x,y) => (y.row.contactProbability ?? -1) - (x.row.contactProbability ?? -1));
    if (coordinateContact) {
      keep(uncertainContacts, candidate, (x,y) => Math.max(y.row.paeBOnA ?? -1,y.row.paeAOnB ?? -1) - Math.max(x.row.paeBOnA ?? -1,x.row.paeAOnB ?? -1));
      keep(lowProbabilityContacts, candidate, (x,y) => (x.row.contactProbability ?? 2) - (y.row.contactProbability ?? 2));
    }
  }
  // Interleave complementary views; do not silently select only supportive rows.
  for (const candidate of selectedPairs) candidates.set(`${candidate.indexA}:${candidate.indexB}`, candidate);
  for (let i = 0; i < sampleLimit; i++) for (const list of [uncertainContacts,highProbability,lowProbabilityContacts]) {
    const candidate = list[i]; if (candidate && candidates.size < sampleLimit) candidates.set(`${candidate.indexA}:${candidate.indexB}`,candidate);
  }
  const atoms = parseContactAtoms(prediction.cif,[chainA,chainB],contactNamespace);
  const groups = new Map<string, typeof atoms>();
  for (const atom of atoms) { const key=`${atom.chainId}:${atom.residueId}`, group=groups.get(key) ?? []; group.push(atom); groups.set(key,group); }
  for (const candidate of candidates.values()) {
    const a=groups.get(`${chainA}:${candidate.coordinateA}`) ?? [], b=groups.get(`${chainB}:${candidate.coordinateB}`) ?? [];
    let min=Infinity;
    for (const left of a) for (const right of b) min=Math.min(min,Math.hypot(left.x-right.x,left.y-right.y,left.z-right.z));
    candidate.row.minimumHeavyAtomDistance=Number.isFinite(min)?min:null;
  }
  return { version:1, tokenPairCount:indicesA.length*indicesB.length,mappedTokenPairCount,coordinateContactTokenPairCount,probabilityAssessedCount,
    meanProbabilityOnCoordinateContacts: contactProbabilityCount ? probabilitySum/contactProbabilityCount : null,
    samples:[...candidates.values()].map(item=>item.row),samplePolicy:'selected residue pairs first, then bounded interleaving: highest-PAE contacts, highest contact probabilities, lowest-probability contacts; counts cover all token pairs',
    sources:{coordinates:prediction.sourceFiles?.structure ?? prediction.path,pae:confidence?.sources?.pae ?? null,
      contactProbability:confidence?.sources?.contactProbs ?? null,plddt:atomMapping?confidence?.sources?.atomPlddts ?? null:confidence?.sources?.plddt ?? null} };
}
