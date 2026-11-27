import { ambiguousCoordinateChains, atomSiteTable, chooseChainNamespace, coordinateChainId, coordinateSequenceId, normalizeCifAtomLoop, parseAtomRows, quoteCifToken } from './structureIndex';
import type { AF3Result, Prediction, ResidueRange } from '../types/af3';
import { analyzeInterfaceContacts, assessedContactJaccard } from './interfaceContacts';

export type Point = { x: number; y: number; z: number };

export type AtomRow = Point & {
  group: string;
  atomName: string;
  chainId: string;
  residueId: string;
  residueName: string;
  residueNumber?: number;
  lineIndex: number;
  tokens: string[];
};

type ParsedAtomLoop = {
  atoms: AtomRow[];
  headers: string[];
  xColumn: number;
  yColumn: number;
  zColumn: number;
};

export type RigidTransform = {
  rotation: [[number, number, number], [number, number, number], [number, number, number]];
  translation: [number, number, number];
};

export type ResidueDisplacement = {
  key: string;
  chainId: string;
  residueNumber: number;
  displacement: number;
};

export type AnchorRelativeOrientation = {
  anchorChainId: string;
  targetChainId: string;
  movingAnchorChainId: string;
  movingTargetChainId: string;
  assessable: boolean;
  reason: string;
  matchedAnchorResidues: number;
  matchedTargetResidues: number;
  anchorRmsd: number | null;
  targetRmsdAfterAnchorAlignment: number | null;
  targetInternalRmsd: number | null;
  rotationAngleDegrees: number | null;
  centroidTranslation: number | null;
};

export type ChainCorrespondence = {
  assessable: boolean;
  ambiguous: boolean;
  reason: string;
  candidateCount: number;
  matchedResidues: number;
  mapping: Array<{ referenceChainId: string; movingChainId: string }>;
};

export type StructuralComparisonModel = {
  predictionId: string;
  label: string;
  alignedResidues: number;
  anchorRmsd?: number | null;
  anchorResidues?: number;
  transform?: RigidTransform;
  alignedCoordinates?: Array<Point & { key: string; chainId: string; residueNumber: number }>;
  globalRmsd: number | null;
  interfaceRmsd: number | null;
  contactJaccard: number | null;
  included: boolean;
  cluster: 'A' | 'B' | 'unavailable';
  reason: string;
  transformedCif?: string;
  residueDisplacements: ResidueDisplacement[];
  anchorRelativeOrientation?: AnchorRelativeOrientation;
  chainCorrespondence?: ChainCorrespondence;
};

export type StructuralEnsembleComparison = {
  referencePredictionId: string;
  referenceLabel: string;
  predictionCount: number;
  independentCoordinateSetCount: number;
  assessable: boolean;
  reason: string;
  interfaceLabel?: string;
  models: StructuralComparisonModel[];
  consensusCount: number;
  medianGlobalRmsd: number | null;
  medianInterfaceRmsd: number | null;
  medianContactJaccard: number | null;
};

const MIN_ALIGNMENT_RESIDUES = 3;
// FoldLens heuristics, not validated AlphaFold confidence thresholds.
const GLOBAL_CONSENSUS_RMSD = 2.5;
const INTERFACE_CONSENSUS_RMSD = 3;
const CONTACT_CONSENSUS_JACCARD = 0.5;

function parseAtomLoop(cif: string, expectedChainIds: string[]): ParsedAtomLoop | null {
  if (!cif.trim()) return null;
  cif = normalizeCifAtomLoop(cif);
  const { headers, rows, startLine } = atomSiteTable(cif);
  if (!headers.length) return null;
  const column = (name: string) => headers.indexOf(`_atom_site.${name}`);
  const groupColumn = column('group_PDB');
  const atomColumn = column('label_atom_id');
  const altColumn = column('label_alt_id');
  const residueNameColumn = column('label_comp_id');
  const xColumn = column('Cartn_x');
  const yColumn = column('Cartn_y');
  const zColumn = column('Cartn_z');
  if (xColumn < 0 || yColumn < 0 || zColumn < 0 || atomColumn < 0) return null;

  const rawRows = rows.map((tokens, rowIndex) => ({ lineIndex: startLine + rowIndex, tokens }));
  const coordinateRows = parseAtomRows(cif);
  const namespace = chooseChainNamespace(coordinateRows, expectedChainIds);
  const ambiguous = ambiguousCoordinateChains(coordinateRows.filter(row => row.group === 'ATOM'), namespace);
  const coordinates = new Map(coordinateRows.map(row => [row.rowIndex, row]));

  const atoms = rawRows.flatMap(({ lineIndex, tokens }): AtomRow[] => {
    if (groupColumn >= 0 && tokens[groupColumn] !== 'ATOM' && tokens[groupColumn] !== 'HETATM') return [];
    const coordinate = coordinates.get(lineIndex - startLine);
    if (!coordinate) return [];
    const chainId = coordinateChainId(coordinate, namespace);
    const sequenceId = coordinateSequenceId(coordinate, namespace);
    const insertion = coordinate.insertionCode ?? '';
    const residueId = `${sequenceId}${insertion}`;
    if (altColumn >= 0 && !['.', '?', 'A', '1'].includes(tokens[altColumn])) return [];
    const x = Number(tokens[xColumn]);
    const y = Number(tokens[yColumn]);
    const z = Number(tokens[zColumn]);
    if (!chainId || ambiguous.has(chainId) || !sequenceId || sequenceId === '.' || sequenceId === '?' || ![x, y, z].every(Number.isFinite)) return [];
    const residueNumber = Number(sequenceId);
    return [{
      group: groupColumn >= 0 ? tokens[groupColumn] : 'ATOM',
      atomName: tokens[atomColumn].toUpperCase(), chainId, residueId,
      residueName: residueNameColumn >= 0 ? tokens[residueNameColumn].toUpperCase() : 'UNK',
      residueNumber: Number.isFinite(residueNumber) ? residueNumber : undefined,
      x, y, z, lineIndex, tokens,
    }];
  });
  return { atoms, headers, xColumn, yColumn, zColumn };
}

// Bounded local cache shared by legacy and ensemble analysis; coordinate text never leaves the browser.
const backboneCache = new Map<string, Map<string, { parsed: ParsedAtomLoop | null; byResidue: Map<string, AtomRow> }>>();
export function backboneMap(cif: string, chainIds: string[]) {
  const signature = [...chainIds].sort().join('\0');
  const cached = backboneCache.get(cif)?.get(signature);
  if (cached) return cached;
  const parsed = parseAtomLoop(cif, chainIds);
  const byResidue = new Map<string, AtomRow>();
  if (!parsed) return { parsed, byResidue };
  const priority = (atomName: string) => atomName === 'CA' ? 3 : atomName === 'P' ? 2 : atomName === "C4'" || atomName === 'C4*' ? 1 : 0;
  for (const atom of parsed.atoms) {
    if (atom.group !== 'ATOM' || !chainIds.includes(atom.chainId) || atom.residueNumber === undefined || priority(atom.atomName) === 0) continue;
    const key = `${atom.chainId}:${atom.residueId}`;
    const previous = byResidue.get(key);
    if (!previous || priority(atom.atomName) > priority(previous.atomName)) byResidue.set(key, atom);
  }
  const result = { parsed, byResidue };
  if (!backboneCache.has(cif)) {
    if (backboneCache.size >= 16) backboneCache.delete(backboneCache.keys().next().value!);
    backboneCache.set(cif, new Map());
  }
  const variants = backboneCache.get(cif)!;
  if (variants.size >= 32) variants.clear();
  variants.set(signature, result);
  return result;
}

function centroid(points: Point[]): Point {
  return points.reduce((center, point) => ({
    x: center.x + point.x / points.length,
    y: center.y + point.y / points.length,
    z: center.z + point.z / points.length,
  }), { x: 0, y: 0, z: 0 });
}

function largestEigenvector(matrix: number[][]) {
  const a = matrix.map((row) => [...row]);
  const vectors: number[][] = Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, col) => row === col ? 1 : 0));
  for (let sweep = 0; sweep < 40; sweep += 1) {
    let p = 0;
    let q = 1;
    let maximum = Math.abs(a[p][q]);
    for (let row = 0; row < 4; row += 1) {
      for (let col = row + 1; col < 4; col += 1) {
        const candidate = Math.abs(a[row][col]);
        if (candidate > maximum) { maximum = candidate; p = row; q = col; }
      }
    }
    if (maximum < 1e-12) break;
    const angle = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    for (let index = 0; index < 4; index += 1) {
      const aip = a[index][p];
      const aiq = a[index][q];
      a[index][p] = cosine * aip - sine * aiq;
      a[index][q] = sine * aip + cosine * aiq;
    }
    for (let index = 0; index < 4; index += 1) {
      const api = a[p][index];
      const aqi = a[q][index];
      a[p][index] = cosine * api - sine * aqi;
      a[q][index] = sine * api + cosine * aqi;
    }
    for (let index = 0; index < 4; index += 1) {
      const vip = vectors[index][p];
      const viq = vectors[index][q];
      vectors[index][p] = cosine * vip - sine * viq;
      vectors[index][q] = sine * vip + cosine * viq;
    }
  }
  let largest = 0;
  for (let index = 1; index < 4; index += 1) if (a[index][index] > a[largest][largest]) largest = index;
  const vector = vectors.map((row) => row[largest]);
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length) as [number, number, number, number];
}

function rotationFromQuaternion([w, x, y, z]: [number, number, number, number]): RigidTransform['rotation'] {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

function rotate(point: Point, rotation: RigidTransform['rotation']): Point {
  return {
    x: rotation[0][0] * point.x + rotation[0][1] * point.y + rotation[0][2] * point.z,
    y: rotation[1][0] * point.x + rotation[1][1] * point.y + rotation[1][2] * point.z,
    z: rotation[2][0] * point.x + rotation[2][1] * point.y + rotation[2][2] * point.z,
  };
}

export function applyRigidTransform(point: Point, transform: RigidTransform): Point {
  const rotated = rotate(point, transform.rotation);
  return { x: rotated.x + transform.translation[0], y: rotated.y + transform.translation[1], z: rotated.z + transform.translation[2] };
}

export function fitRigidTransform(reference: Point[], moving: Point[]): RigidTransform | null {
  if (reference.length !== moving.length || reference.length < MIN_ALIGNMENT_RESIDUES
    || [...reference, ...moving].some(point => ![point.x, point.y, point.z].every(Number.isFinite))) return null;
  const referenceCenter = centroid(reference);
  const movingCenter = centroid(moving);
  const covariance = Array.from({ length: 3 }, () => [0, 0, 0]);
  for (let index = 0; index < reference.length; index += 1) {
    const p = { x: moving[index].x - movingCenter.x, y: moving[index].y - movingCenter.y, z: moving[index].z - movingCenter.z };
    const q = { x: reference[index].x - referenceCenter.x, y: reference[index].y - referenceCenter.y, z: reference[index].z - referenceCenter.z };
    const pv = [p.x, p.y, p.z];
    const qv = [q.x, q.y, q.z];
    for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) covariance[row][col] += pv[row] * qv[col];
  }
  const [[sxx, sxy, sxz], [syx, syy, syz], [szx, szy, szz]] = covariance;
  const trace = sxx + syy + szz;
  const horn = [
    [trace, syz - szy, szx - sxz, sxy - syx],
    [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy],
    [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz],
  ];
  const rotation = rotationFromQuaternion(largestEigenvector(horn));
  const movedCenter = rotate(movingCenter, rotation);
  return {
    rotation,
    translation: [referenceCenter.x - movedCenter.x, referenceCenter.y - movedCenter.y, referenceCenter.z - movedCenter.z],
  };
}

function rotationAngleDegrees(rotation: RigidTransform['rotation']) {
  const cosine = Math.max(-1, Math.min(1, (rotation[0][0] + rotation[1][1] + rotation[2][2] - 1) / 2));
  return Math.acos(cosine) * 180 / Math.PI;
}

/**
 * Measures target-chain motion after aligning only the declared anchor chain.
 * Rotation and centroid translation are intentionally reported separately.
 */
export function measureAnchorRelativeOrientation(
  referenceCif: string,
  movingCif: string,
  anchorChainId: string,
  targetChainId: string,
  movingAnchorChainId = anchorChainId,
  movingTargetChainId = targetChainId,
  namespaceChainIds?: string[],
): AnchorRelativeOrientation {
  const unavailable = (reason: string, matchedAnchorResidues: number, matchedTargetResidues: number): AnchorRelativeOrientation => ({
    anchorChainId, targetChainId, movingAnchorChainId, movingTargetChainId, assessable: false, reason, matchedAnchorResidues, matchedTargetResidues,
    anchorRmsd: null, targetRmsdAfterAnchorAlignment: null, targetInternalRmsd: null, rotationAngleDegrees: null, centroidTranslation: null,
  });
  if (anchorChainId === targetChainId) return unavailable('Anchor and target chains must be different.', 0, 0);

  const referenceAnchor = backboneMap(referenceCif, namespaceChainIds ?? [anchorChainId, targetChainId]).byResidue;
  const movingAnchor = backboneMap(movingCif, namespaceChainIds ?? [movingAnchorChainId, movingTargetChainId]).byResidue;
  const anchorKeys = [...referenceAnchor.keys()].filter((key) => key.startsWith(`${anchorChainId}:`) && movingAnchor.has(`${movingAnchorChainId}:${key.split(':').slice(1).join(':')}`)).sort();
  const referenceTarget = referenceAnchor;
  const movingTarget = movingAnchor;
  const targetKeys = [...referenceTarget.keys()].filter((key) => key.startsWith(`${targetChainId}:`) && movingTarget.has(`${movingTargetChainId}:${key.split(':').slice(1).join(':')}`)).sort();
  if (anchorKeys.length < MIN_ALIGNMENT_RESIDUES) return unavailable(`Only ${anchorKeys.length} matching anchor-chain backbone residues were found.`, anchorKeys.length, targetKeys.length);
  if (targetKeys.length < MIN_ALIGNMENT_RESIDUES) return unavailable(`Only ${targetKeys.length} matching target-chain backbone residues were found.`, anchorKeys.length, targetKeys.length);

  const referenceAnchorPoints = anchorKeys.map((key) => referenceAnchor.get(key)!);
  const movingAnchorPoints = anchorKeys.map((key) => movingAnchor.get(`${movingAnchorChainId}:${key.split(':').slice(1).join(':')}`)!);
  const anchorTransform = fitRigidTransform(referenceAnchorPoints, movingAnchorPoints);
  if (!anchorTransform) return unavailable('The anchor-chain transform could not be fitted.', anchorKeys.length, targetKeys.length);

  const referenceTargetPoints = targetKeys.map((key) => referenceTarget.get(key)!);
  const anchorAlignedTargetPoints = targetKeys.map((key) => applyRigidTransform(movingTarget.get(`${movingTargetChainId}:${key.split(':').slice(1).join(':')}`)!, anchorTransform));
  const targetTransform = fitRigidTransform(referenceTargetPoints, anchorAlignedTargetPoints);
  if (!targetTransform) return unavailable('The target-chain transform could not be fitted.', anchorKeys.length, targetKeys.length);
  const referenceTargetCenter = centroid(referenceTargetPoints);
  const movingTargetCenter = centroid(anchorAlignedTargetPoints);
  const centroidTranslation = Math.hypot(
    referenceTargetCenter.x - movingTargetCenter.x,
    referenceTargetCenter.y - movingTargetCenter.y,
    referenceTargetCenter.z - movingTargetCenter.z,
  );
  return {
    anchorChainId,
    targetChainId,
    movingAnchorChainId,
    movingTargetChainId,
    assessable: true,
    reason: `Aligned ${anchorKeys.length} anchor residues and measured ${targetKeys.length} target residues.`,
    matchedAnchorResidues: anchorKeys.length,
    matchedTargetResidues: targetKeys.length,
    anchorRmsd: rmsd(referenceAnchorPoints, movingAnchorPoints, anchorTransform),
    targetRmsdAfterAnchorAlignment: rmsd(referenceTargetPoints, anchorAlignedTargetPoints, { rotation: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] }),
    targetInternalRmsd: rmsd(referenceTargetPoints, anchorAlignedTargetPoints, targetTransform),
    rotationAngleDegrees: rotationAngleDegrees(targetTransform.rotation),
    centroidTranslation,
  };
}

export function rmsd(reference: Point[], moving: Point[], transform: RigidTransform) {
  if (!reference.length || reference.length !== moving.length) return null;
  const sum = reference.reduce((total, point, index) => {
    const aligned = applyRigidTransform(moving[index], transform);
    return total + (point.x - aligned.x) ** 2 + (point.y - aligned.y) ** 2 + (point.z - aligned.z) ** 2;
  }, 0);
  return Math.sqrt(sum / reference.length);
}

function permutations(values: string[]): string[][] {
  if (values.length <= 1) return [values];
  return values.flatMap((value, index) => permutations([...values.slice(0, index), ...values.slice(index + 1)]).map((tail) => [value, ...tail]));
}

function chainSignature(points: Map<string, AtomRow>, chainId: string) {
  return [...points.values()]
    .filter((atom) => atom.chainId === chainId && atom.residueNumber !== undefined)
    .sort((left, right) => left.residueNumber! - right.residueNumber!)
    .map((atom) => `${atom.residueId}:${atom.residueName}`)
    .join('|');
}

export function mappedBackbonePoints(
  reference: Map<string, AtomRow>,
  moving: Map<string, AtomRow>,
  mapping: Map<string, string>,
) {
  const keys = [...reference.keys()].filter((key) => {
    const separator = key.indexOf(':');
    const referenceChainId = key.slice(0, separator);
    const movingChainId = mapping.get(referenceChainId);
    const counterpart = movingChainId ? moving.get(`${movingChainId}:${key.slice(separator + 1)}`) : undefined;
    return Boolean(counterpart && counterpart.residueName === reference.get(key)!.residueName && counterpart.atomName === reference.get(key)!.atomName);
  }).sort();
  return {
    keys,
    referencePoints: keys.map((key) => reference.get(key)!),
    movingPoints: keys.map((key) => {
      const separator = key.indexOf(':');
      return moving.get(`${mapping.get(key.slice(0, separator))}:${key.slice(separator + 1)}`)!;
    }),
  };
}

/**
 * Resolves permutations only between chains with identical residue signatures,
 * then chooses the mapping with the lowest whole-complex backbone RMSD.
 */
export function resolveChainCorrespondence(referenceCif: string, movingCif: string, chainIds: string[]): ChainCorrespondence {
  const sortedChainIds = [...new Set(chainIds)].sort();
  const reference = backboneMap(referenceCif, sortedChainIds).byResidue;
  const moving = backboneMap(movingCif, sortedChainIds).byResidue;
  return resolveChainCorrespondenceFromBackbones(reference, moving, sortedChainIds);
}

export function resolveChainCorrespondenceFromBackbones(
  reference: Map<string, AtomRow>,
  moving: Map<string, AtomRow>,
  chainIds: string[],
): ChainCorrespondence {
  const sortedChainIds = [...new Set(chainIds)].sort();
  const unavailable = (reason: string): ChainCorrespondence => ({ assessable: false, ambiguous: false, reason, candidateCount: 0, matchedResidues: 0, mapping: [] });
  if (!sortedChainIds.length) return unavailable('No comparable polymer chains were declared.');

  const referenceGroups = new Map<string, string[]>();
  const movingGroups = new Map<string, string[]>();
  for (const chainId of sortedChainIds) {
    const referenceSignature = chainSignature(reference, chainId);
    const movingSignature = chainSignature(moving, chainId);
    if (!referenceSignature || !movingSignature) return unavailable(`Chain ${chainId} is missing comparable backbone residues.`);
    referenceGroups.set(referenceSignature, [...(referenceGroups.get(referenceSignature) ?? []), chainId]);
    movingGroups.set(movingSignature, [...(movingGroups.get(movingSignature) ?? []), chainId]);
  }
  const signatures = [...referenceGroups.keys()].sort();
  if (signatures.length !== movingGroups.size || signatures.some((signature) => referenceGroups.get(signature)?.length !== movingGroups.get(signature)?.length)) {
    return unavailable('Reference and moving predictions do not have compatible chain residue signatures.');
  }

  let candidates: Array<Map<string, string>> = [new Map()];
  for (const signature of signatures) {
    const referenceChains = [...referenceGroups.get(signature)!].sort();
    const movingChains = [...movingGroups.get(signature)!].sort();
    // Avoid constructing a factorial-sized intermediate array before applying
    // the global candidate bound (7! already exceeds the 720-candidate cap).
    if (movingChains.length > 6) return unavailable('Equivalent-chain permutations exceed the bounded correspondence search.');
    const groupPermutations = permutations(movingChains);
    if (candidates.length * groupPermutations.length > 720) return unavailable('Equivalent-chain permutations exceed the bounded correspondence search.');
    candidates = candidates.flatMap((candidate) => groupPermutations.map((permutation) => {
      const next = new Map(candidate);
      referenceChains.forEach((referenceChainId, index) => next.set(referenceChainId, permutation[index]));
      return next;
    }));
  }

  const evaluated = candidates.flatMap((mapping) => {
    const points = mappedBackbonePoints(reference, moving, mapping);
    const transform = fitRigidTransform(points.referencePoints, points.movingPoints);
    const value = transform ? rmsd(points.referencePoints, points.movingPoints, transform) : null;
    return value === null ? [] : [{ mapping, matchedResidues: points.keys.length, rmsd: value, lexical: sortedChainIds.map((chainId) => `${chainId}:${mapping.get(chainId)}`).join('|') }];
  }).sort((left, right) => left.rmsd - right.rmsd || left.lexical.localeCompare(right.lexical));
  const best = evaluated[0];
  if (!best) return unavailable('No chain correspondence produced a valid backbone alignment.');
  const ambiguous = Boolean(evaluated[1] && Math.abs(evaluated[1].rmsd - best.rmsd) <= 1e-6);
  return {
    assessable: true,
    ambiguous,
    reason: ambiguous
      ? `Selected a deterministic mapping among ${evaluated.length} geometrically equivalent chain correspondences.`
      : `Selected the lowest-RMSD mapping from ${evaluated.length} compatible chain correspondence${evaluated.length === 1 ? '' : 's'}.`,
    candidateCount: evaluated.length,
    matchedResidues: best.matchedResidues,
    mapping: sortedChainIds.map((referenceChainId) => ({ referenceChainId, movingChainId: best.mapping.get(referenceChainId)! })),
  };
}


export function transformCifCoordinates(cif: string, transform: RigidTransform, chainIds: string[]) {
  const normalized = normalizeCifAtomLoop(cif);
  const lines = normalized.split(/\r?\n/);
  const { headers, rows, startLine: start } = atomSiteTable(normalized);
  if (!headers.length) return cif;
  const columns = ['Cartn_x','Cartn_y','Cartn_z'].map(name => headers.indexOf(`_atom_site.${name}`));
  if (columns.some(column => column < 0)) return cif;
  for (const row of parseAtomRows(normalized)) {
    const tokens = [...rows[row.rowIndex]];
    const aligned = applyRigidTransform(row,transform);
    [aligned.x,aligned.y,aligned.z].forEach((value,index) => { tokens[columns[index]] = String(value); });
    lines[start + row.rowIndex] = tokens.map(quoteCifToken).join(' ');
  }
  return lines.join('\n');
}

export function median(values: Array<number | null>) {
  const finite = values.filter((value): value is number => value !== null && Number.isFinite(value)).sort((a, b) => a - b);
  if (!finite.length) return null;
  const middle = Math.floor(finite.length / 2);
  return finite.length % 2 ? finite[middle] : (finite[middle - 1] + finite[middle]) / 2;
}

function rangeContains(ranges: ResidueRange[], chainId: string, residueNumber: number) {
  return ranges.some((range) => range.chainId === chainId && residueNumber >= range.start && residueNumber <= range.end);
}

/** Backbone identity at CIF precision; distinct coordinates do not imply independent seeds. */
export function predictionCoordinateFingerprint(prediction: Prediction, chainIds: string[]) {
  return coordinateFingerprint(backboneMap(prediction.cif, chainIds).byResidue);
}

function coordinateFingerprint(points: Map<string, AtomRow>) {
  return [...points.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, point]) => (
    `${key}:${point.x.toFixed(3)}:${point.y.toFixed(3)}:${point.z.toFixed(3)}`
  )).join('|');
}

export function compareOne(
  reference: Prediction,
  moving: Prediction,
  chainIds: string[],
  interfaceRanges: ResidueRange[],
  contactPair?: [string, string],
  includeTransformedCif = true,
  options: { anchorKeys?: Set<string>; correspondence?: ChainCorrespondence; interfaceKeys?: Set<string>; rejectDegenerate?: boolean } = {},
): StructuralComparisonModel {
  const referenceBackbone = backboneMap(reference.cif, chainIds).byResidue;
  const movingBackbone = backboneMap(moving.cif, chainIds).byResidue;
  const chainCorrespondence = options.correspondence ?? resolveChainCorrespondenceFromBackbones(referenceBackbone, movingBackbone, chainIds);
  const mapping = new Map(chainCorrespondence.mapping.map((item) => [item.referenceChainId, item.movingChainId]));
  const { keys, referencePoints, movingPoints } = chainCorrespondence.assessable
    ? mappedBackbonePoints(referenceBackbone, movingBackbone, mapping)
    : { keys: [], referencePoints: [], movingPoints: [] };
  const fitIndices = keys.flatMap((key, index) => !options.anchorKeys || options.anchorKeys.has(key) ? [index] : []);
  const anchorReference = fitIndices.map(index => referencePoints[index]);
  const anchorMoving = fitIndices.map(index => movingPoints[index]);
  const transform = options.rejectDegenerate && (!hasNonCollinearPoints(anchorReference) || !hasNonCollinearPoints(anchorMoving))
    ? null : fitRigidTransform(anchorReference, anchorMoving);
  const mappedContactPair = contactPair && chainCorrespondence.assessable && mapping.has(contactPair[0]) && mapping.has(contactPair[1])
    ? [mapping.get(contactPair[0])!, mapping.get(contactPair[1])!] as [string, string]
    : undefined;
  const anchorRelativeOrientation = contactPair && mappedContactPair ? measureAnchorRelativeOrientation(reference.cif, moving.cif, contactPair[0], contactPair[1], mappedContactPair[0], mappedContactPair[1], chainIds) : undefined;
  if (!transform) return {
    predictionId: moving.id, label: moving.label, alignedResidues: keys.length, globalRmsd: null, interfaceRmsd: null,
    anchorRmsd: null, anchorResidues: fitIndices.length, contactJaccard: null, included: false, cluster: 'unavailable', reason: chainCorrespondence.assessable ? (fitIndices.length < 3 ? 'Not enough matching residues to align this selection.' : 'Alignment unavailable: anchor coordinates are collinear or degenerate.') : chainCorrespondence.reason, residueDisplacements: [], anchorRelativeOrientation, chainCorrespondence,
  };
  const globalRmsd = rmsd(referencePoints, movingPoints, transform);
  const interfaceKeys = keys.filter((key) => {
    if (options.interfaceKeys) return options.interfaceKeys.has(key);
    const atom = referenceBackbone.get(key)!;
    return atom.residueNumber !== undefined && rangeContains(interfaceRanges, atom.chainId, atom.residueNumber);
  });
  const interfaceRmsd = interfaceKeys.length >= MIN_ALIGNMENT_RESIDUES ? rmsd(
    interfaceKeys.map((key) => referenceBackbone.get(key)!),
    interfaceKeys.map((key) => {
      const separator = key.indexOf(':');
      return movingBackbone.get(`${mapping.get(key.slice(0, separator))}:${key.slice(separator + 1)}`)!;
    }),
    transform,
  ) : null;
  let overlap: number | null = null;
  if (contactPair && mappedContactPair) {
    const referenceContact = analyzeInterfaceContacts(reference.cif, [contactPair], undefined, chainIds).values().next().value;
    const movingContact = analyzeInterfaceContacts(moving.cif, [mappedContactPair], undefined, chainIds).values().next().value;
    if (referenceContact?.available && movingContact?.available) {
      overlap = assessedContactJaccard(referenceContact, movingContact);
    }
  }
  const residueDisplacements = keys.flatMap((key): ResidueDisplacement[] => {
    const referenceAtom = referenceBackbone.get(key)!;
    const separator = key.indexOf(':');
    const movingAtom = applyRigidTransform(movingBackbone.get(`${mapping.get(key.slice(0, separator))}:${key.slice(separator + 1)}`)!, transform);
    if (referenceAtom.residueNumber === undefined) return [];
    return [{
      key, chainId: referenceAtom.chainId, residueNumber: referenceAtom.residueNumber,
      displacement: Math.hypot(referenceAtom.x - movingAtom.x, referenceAtom.y - movingAtom.y, referenceAtom.z - movingAtom.z),
    }];
  });
  const included = globalRmsd !== null && globalRmsd <= GLOBAL_CONSENSUS_RMSD
    && (interfaceRmsd === null || interfaceRmsd <= INTERFACE_CONSENSUS_RMSD)
    && (overlap === null || overlap >= CONTACT_CONSENSUS_JACCARD);
  return {
    predictionId: moving.id,
    label: moving.label,
    alignedResidues: keys.length,
    anchorRmsd: rmsd(anchorReference, anchorMoving, transform),
    anchorResidues: fitIndices.length,
    transform,
    alignedCoordinates: keys.map((key, index) => ({ key, chainId: referencePoints[index].chainId, residueNumber: referencePoints[index].residueNumber!, ...applyRigidTransform(movingPoints[index], transform) })),
    globalRmsd,
    interfaceRmsd,
    contactJaccard: overlap,
    included,
    cluster: included ? 'A' : 'B',
    reason: included ? 'Within FoldLens heuristic structural agreement thresholds (not validated AF3 criteria).' : 'Outside at least one FoldLens heuristic structural agreement threshold (not validated AF3 criteria).',
    transformedCif: includeTransformedCif ? transformCifCoordinates(moving.cif, transform, chainIds) : undefined,
    residueDisplacements,
    anchorRelativeOrientation,
    chainCorrespondence,
  };
}

export function buildStructuralEnsembleComparison(
  result: AF3Result,
  reference: Prediction,
  interfaceChains?: [string, string],
  options: { includeTransformedCif?: boolean } = {},
): StructuralEnsembleComparison {
  const chainIds = result.chains.filter((chain) => chain.kind !== 'ligand').map((chain) => chain.id);
  const backboneByPrediction = result.predictions.map((prediction) => ({ prediction, backbone: backboneMap(prediction.cif, chainIds).byResidue }));
  const independentCoordinateSetCount = new Set(backboneByPrediction.map(({ backbone }) => coordinateFingerprint(backbone)).filter(Boolean)).size;
  const contactPair = interfaceChains;
  const referenceContact = contactPair ? analyzeInterfaceContacts(reference.cif, [contactPair], undefined, chainIds).values().next().value : undefined;
  const interfaceRanges = referenceContact?.residueRanges ?? [];
  const referenceBackbone = backboneByPrediction.find(({ prediction }) => prediction.id === reference.id)?.backbone ?? new Map<string, AtomRow>();
  const referenceModel: StructuralComparisonModel = {
    predictionId: reference.id,
    label: reference.label,
    alignedResidues: referenceBackbone.size,
    globalRmsd: referenceBackbone.size >= MIN_ALIGNMENT_RESIDUES ? 0 : null,
    interfaceRmsd: interfaceRanges.length ? 0 : null,
    contactJaccard: referenceContact?.signature.length ? 1 : null,
    included: referenceBackbone.size >= MIN_ALIGNMENT_RESIDUES,
    cluster: referenceBackbone.size >= MIN_ALIGNMENT_RESIDUES ? 'A' : 'unavailable',
    reason: 'Reference prediction.',
    residueDisplacements: [...referenceBackbone.entries()].flatMap(([key, atom]): ResidueDisplacement[] => atom.residueNumber === undefined ? [] : [{ key, chainId: atom.chainId, residueNumber: atom.residueNumber, displacement: 0 }]),
    anchorRelativeOrientation: contactPair ? measureAnchorRelativeOrientation(reference.cif, reference.cif, contactPair[0], contactPair[1], contactPair[0], contactPair[1], chainIds) : undefined,
    chainCorrespondence: {
      assessable: referenceBackbone.size >= MIN_ALIGNMENT_RESIDUES,
      ambiguous: false,
      reason: 'Reference prediction uses identity chain correspondence.',
      candidateCount: 1,
      matchedResidues: referenceBackbone.size,
      mapping: chainIds.map((chainId) => ({ referenceChainId: chainId, movingChainId: chainId })),
    },
  };
  const models = result.predictions.map((prediction) => prediction.id === reference.id
    ? referenceModel
    : compareOne(reference, prediction, chainIds, interfaceRanges, contactPair, options.includeTransformedCif ?? true));
  const successfullyAligned = models.filter((model) => model.globalRmsd !== null);
  const assessable = independentCoordinateSetCount > 1 && successfullyAligned.length > 1;
  const reason = assessable
    ? `Compared ${successfullyAligned.length} structurally aligned predictions using matching backbone residues.`
    : independentCoordinateSetCount <= 1
      ? 'Reproducibility not assessable: the loaded predictions share identical backbone coordinates.'
      : 'Reproducibility not assessable: fewer than two predictions could be structurally aligned.';
  const comparisonModels = models.filter((model) => model.predictionId !== reference.id);
  return {
    referencePredictionId: reference.id,
    referenceLabel: reference.label,
    predictionCount: result.predictions.length,
    independentCoordinateSetCount,
    assessable,
    reason,
    interfaceLabel: interfaceChains?.join('–'),
    models,
    consensusCount: assessable ? models.filter((model) => model.included).length : 0,
    medianGlobalRmsd: assessable ? median(comparisonModels.map((model) => model.globalRmsd)) : null,
    medianInterfaceRmsd: assessable ? median(comparisonModels.map((model) => model.interfaceRmsd)) : null,
    medianContactJaccard: assessable ? median(comparisonModels.map((model) => model.contactJaccard)) : null,
  };
}

/**
 * Builds the ensemble comparison from a deterministic medoid-like reference.
 * The automatic Finding layer must not depend on the model currently selected
 * in the viewer, so it ranks every possible reference by comparability first
 * and median global RMSD second.
 */
export function buildDeterministicStructuralEnsembleComparison(
  result: AF3Result,
  interfaceChains?: [string, string],
  options: { includeTransformedCif?: boolean } = {},
): StructuralEnsembleComparison {
  const chainIds = result.chains.filter((chain) => chain.kind !== 'ligand').map((chain) => chain.id);
  const parsed = result.predictions.map((prediction) => ({
    prediction,
    backbone: backboneMap(prediction.cif, chainIds).byResidue,
  }));
  const independentCoordinateSetCount = new Set(parsed.map(({ backbone }) => coordinateFingerprint(backbone)).filter(Boolean)).size;
  const candidates = parsed.map(({ prediction: reference, backbone: referenceBackbone }) => {
    const globalRmsds = parsed.map(({ prediction: moving, backbone: movingBackbone }) => {
      if (moving.id === reference.id) return referenceBackbone.size >= MIN_ALIGNMENT_RESIDUES ? 0 : null;
      const correspondence = resolveChainCorrespondenceFromBackbones(referenceBackbone, movingBackbone, chainIds);
      if (!correspondence.assessable) return null;
      const mapping = new Map(correspondence.mapping.map((item) => [item.referenceChainId, item.movingChainId]));
      const points = mappedBackbonePoints(referenceBackbone, movingBackbone, mapping);
      const transform = fitRigidTransform(points.referencePoints, points.movingPoints);
      return transform ? rmsd(points.referencePoints, points.movingPoints, transform) : null;
    });
    const comparableCount = globalRmsds.filter((value) => value !== null).length;
    return {
      prediction: reference,
      assessable: independentCoordinateSetCount > 1 && comparableCount > 1,
      comparableCount,
      medianGlobalRmsd: median(globalRmsds.filter((_value, index) => parsed[index].prediction.id !== reference.id)),
    };
  });
  const ranked = [...candidates].sort((left, right) => {
    if (left.assessable !== right.assessable) return left.assessable ? -1 : 1;
    if (left.comparableCount !== right.comparableCount) return right.comparableCount - left.comparableCount;
    const leftMedian = left.medianGlobalRmsd ?? Number.POSITIVE_INFINITY;
    const rightMedian = right.medianGlobalRmsd ?? Number.POSITIVE_INFINITY;
    if (leftMedian !== rightMedian) return leftMedian - rightMedian;
    return left.prediction.id.localeCompare(right.prediction.id);
  });
  const reference = ranked[0]?.prediction ?? result.predictions[0];
  return buildStructuralEnsembleComparison(result, reference, interfaceChains, options);
}

/** A rigid pose is not determined by coincident or collinear anchor points. */
export function hasNonCollinearPoints(points: Point[]) {
  if (points.length < 3) return false;
  const origin = points[0];
  const second = points.find(p => Math.hypot(p.x - origin.x, p.y - origin.y, p.z - origin.z) > 1e-6);
  if (!second) return false;
  const a = [second.x-origin.x, second.y-origin.y, second.z-origin.z];
  return points.some(p => {
    const b = [p.x-origin.x, p.y-origin.y, p.z-origin.z];
    return Math.hypot(a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]) > 1e-6;
  });
}

/** Partial structures are compared only where residue identity supports a unique chain mapping.
 * No nearest-coordinate or chain-name guess is used when sequence correspondence is ambiguous.
 */
export function resolvePartialChainCorrespondence(reference: Map<string, AtomRow>, moving: Map<string, AtomRow>, chainIds: string[]): ChainCorrespondence {
  const full = resolveChainCorrespondenceFromBackbones(reference, moving, chainIds);
  if (full.assessable) return full;
  const mapping: ChainCorrespondence['mapping'] = [];
  for (const referenceChainId of chainIds) {
    const source = [...reference.values()].filter(p => p.chainId === referenceChainId);
    if (!source.length) continue;
    const candidates = chainIds.filter(movingChainId => {
      const paired = source.flatMap(p => {
        const q = moving.get(`${movingChainId}:${p.residueId}`);
        return q ? [{ p, q }] : [];
      });
      return paired.length > 0 && paired.every(({ p, q }) => p.residueName === q.residueName && p.atomName === q.atomName);
    });
    if (candidates.length > 1) return { ...full, reason: 'Incomplete chains have ambiguous residue correspondence; alignment unavailable.' };
    if (candidates.length === 1) mapping.push({ referenceChainId, movingChainId: candidates[0] });
  }
  if (!mapping.length || new Set(mapping.map(m => m.movingChainId)).size !== mapping.length) return full;
  const matchedResidues = mappedBackbonePoints(reference, moving, new Map(mapping.map(m => [m.referenceChainId,m.movingChainId]))).keys.length;
  return { assessable: true, ambiguous: false, reason: 'Unique partial residue correspondence; missing residues excluded.', candidateCount: 1, matchedResidues, mapping };
}
