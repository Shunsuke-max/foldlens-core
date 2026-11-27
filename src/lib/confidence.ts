import type { AF3Confidence } from '../types/af3';

/** Every token-level array describes the same axis; atom-level arrays share their own axis. */
export function confidenceDimensionsMatch(confidence: AF3Confidence) {
  const tokenSizes = [confidence.pae, confidence.contactProbs, confidence.tokenChainIds,
    confidence.tokenResidueIds, confidence.tokenPlddts, confidence.tokenResidues]
    .filter(value => value !== undefined).map(value => value.length);
  return tokenSizes.every(size => size === tokenSizes[0])
    && (!confidence.atomPlddts || !confidence.atomChainIds || confidence.atomPlddts.length === confidence.atomChainIds.length);
}

export function confidenceLabel(value?: number, kind: 'iptm' | 'ptm' = 'iptm') {
  if (value === undefined) return 'Not available';
  if (value >= 0.8) return 'High';
  if (value >= (kind === 'ptm' ? 0.5 : 0.6)) return 'Mixed';
  return 'Low';
}
