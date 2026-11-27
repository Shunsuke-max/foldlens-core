import { ambiguousCoordinateChains, chooseChainNamespace, coordinateChainId, coordinateSequenceId, parseAtomRows, type ChainNamespace } from './structureIndex';
import type { ResidueRange } from '../types/af3';

type AtomRecord = {
  chainId: string;
  residueId: string;
  residueNumber?: number;
  x: number;
  y: number;
  z: number;
};

export type InterfaceContactAnalysis = {
  coordinateNamespace?: ChainNamespace;
  available: boolean;
  chainA: string;
  chainB: string;
  contactCount: number;
  contactingResidueCountA: number;
  contactingResidueCountB: number;
  residueRanges: ResidueRange[];
  signature: string[];
  /** Observed polymer heavy-atom residues, including those with no contact. */
  availableResidueIdsA: string[];
  availableResidueIdsB: string[];
};

export const DEFAULT_CONTACT_DISTANCE = 5;

function mergeResidues(chainId: string, residues: number[]): ResidueRange[] {
  const sorted = [...new Set(residues)].sort((a, b) => a - b);
  const ranges: ResidueRange[] = [];
  for (const residue of sorted) {
    const previous = ranges.at(-1);
    if (previous && residue <= previous.end + 1) previous.end = residue;
    else ranges.push({ chainId, start: residue, end: residue });
  }
  return ranges;
}

export function parseContactAtoms(cif: string, expectedChainIds: string[], namespace?: ChainNamespace): AtomRecord[] {
  const rows = parseAtomRows(cif);
  const expected = new Set(expectedChainIds);
  namespace ??= chooseChainNamespace(rows, expectedChainIds);
  const ambiguous = ambiguousCoordinateChains(rows.filter(row => row.group === 'ATOM'), namespace);
  const seen = new Set<string>();
  return rows.flatMap((row): AtomRecord[] => {
    if (row.group !== 'ATOM' || ['H', 'D'].includes(row.element.toUpperCase()) || (!row.element && /^[HD]/.test(row.atomName))) return [];
    const chainId = coordinateChainId(row, namespace!);
    const seq = coordinateSequenceId(row, namespace!);
    if (!chainId || !expected.has(chainId) || ambiguous.has(chainId) || !seq) return [];
    // Deterministic primary alternate conformer only; insertion codes remain distinct.
    if (row.altLoc && row.altLoc !== 'A' && row.altLoc !== '1') return [];
    const residueId = `${seq}${row.insertionCode ?? ''}`;
    const atomId = `${chainId}:${residueId}:${row.atomName}`;
    if (seen.has(atomId)) return [];
    seen.add(atomId);
    const residueNumber = Number(seq);
    return [{ chainId, residueId, residueNumber: Number.isInteger(residueNumber) ? residueNumber : undefined, x: row.x, y: row.y, z: row.z }];
  });
}

function bucketKey(x: number, y: number, z: number, size: number) {
  return `${Math.floor(x / size)}:${Math.floor(y / size)}:${Math.floor(z / size)}`;
}

function analyzePair(atoms: AtomRecord[], chainA: string, chainB: string, contactDistance: number): InterfaceContactAnalysis {
  const atomsA = atoms.filter((atom) => atom.chainId === chainA);
  const atomsB = atoms.filter((atom) => atom.chainId === chainB);
  const buckets = new Map<string, AtomRecord[]>();
  for (const atom of atomsB) {
    const key = bucketKey(atom.x, atom.y, atom.z, contactDistance);
    const bucket = buckets.get(key) ?? [];
    bucket.push(atom);
    buckets.set(key, bucket);
  }

  const distanceSquared = contactDistance * contactDistance;
  const contactPairs = new Set<string>();
  const residuesA = new Map<string, number | undefined>();
  const residuesB = new Map<string, number | undefined>();
  for (const atomA of atomsA) {
    const bx = Math.floor(atomA.x / contactDistance);
    const by = Math.floor(atomA.y / contactDistance);
    const bz = Math.floor(atomA.z / contactDistance);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const nearby = buckets.get(`${bx + dx}:${by + dy}:${bz + dz}`) ?? [];
          for (const atomB of nearby) {
            const squared = (atomA.x - atomB.x) ** 2 + (atomA.y - atomB.y) ** 2 + (atomA.z - atomB.z) ** 2;
            if (squared > distanceSquared) continue;
            contactPairs.add(`${atomA.residueId}|${atomB.residueId}`);
            residuesA.set(atomA.residueId, atomA.residueNumber);
            residuesB.set(atomB.residueId, atomB.residueNumber);
          }
        }
      }
    }
  }

  const numericA = [...residuesA.values()].filter((value): value is number => value !== undefined);
  const numericB = [...residuesB.values()].filter((value): value is number => value !== undefined);
  return {
    available: atomsA.length > 0 && atomsB.length > 0,
    chainA,
    chainB,
    contactCount: contactPairs.size,
    contactingResidueCountA: residuesA.size,
    contactingResidueCountB: residuesB.size,
    residueRanges: [...mergeResidues(chainA, numericA), ...mergeResidues(chainB, numericB)],
    signature: [...contactPairs].sort(),
    availableResidueIdsA: [...new Set(atomsA.map(atom => atom.residueId))],
    availableResidueIdsB: [...new Set(atomsB.map(atom => atom.residueId))],
  };
}

const analysisCache = new Map<string, Map<string, Map<string, InterfaceContactAnalysis>>>();

export function analyzeInterfaceContacts(
  cif: string,
  pairs: Array<[string, string]>,
  contactDistance = DEFAULT_CONTACT_DISTANCE,
  namespaceChainIds: string[] | ChainNamespace = [...new Set(pairs.flat())],
): Map<string, InterfaceContactAnalysis> {
  const signature = JSON.stringify([pairs,contactDistance,namespaceChainIds]);
  const cached = analysisCache.get(cif)?.get(signature);
  if (cached) return cached;
  const expectedChainIds = [...new Set(pairs.flat())];
  const namespace = typeof namespaceChainIds === 'string' ? namespaceChainIds : chooseChainNamespace(parseAtomRows(cif), namespaceChainIds);
  const atoms = parseContactAtoms(cif, expectedChainIds, namespace);
  const contacts = new Map(pairs.map(([chainA, chainB]) => {
    const result = analyzePair(atoms, chainA, chainB, contactDistance);
    return [`${chainA}\u0000${chainB}`, { ...result, coordinateNamespace: namespace }] as const;
  }));
  if (!analysisCache.has(cif)) {
    if (analysisCache.size >= 16) analysisCache.delete(analysisCache.keys().next().value!);
    analysisCache.set(cif,new Map());
  }
  const variants = analysisCache.get(cif)!;
  if (variants.size >= 64) variants.clear();
  variants.set(signature,contacts);
  return contacts;
}

export function contactJaccard(left: string[], right: string[]) {
  if (!left.length && !right.length) return null;
  if (!left.length || !right.length) return 0;
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  let intersection = 0;
  for (const value of leftSet) if (rightSet.has(value)) intersection += 1;
  return intersection / (leftSet.size + rightSet.size - intersection);
}

/** Missing heavy-atom observations are outside the comparison denominator. */
export function assessedContactJaccard(left: InterfaceContactAnalysis, right: InterfaceContactAnalysis) {
  if (!left.available || !right.available) return null;
  const rightA = new Set(right.availableResidueIdsA), rightB = new Set(right.availableResidueIdsB);
  const a = new Set(left.availableResidueIdsA.filter(id => rightA.has(id)));
  const b = new Set(left.availableResidueIdsB.filter(id => rightB.has(id)));
  const assessable = (signature: string) => {
    const [first, second] = signature.split('|');
    return a.has(first) && b.has(second);
  };
  return contactJaccard(left.signature.filter(assessable), right.signature.filter(assessable));
}
