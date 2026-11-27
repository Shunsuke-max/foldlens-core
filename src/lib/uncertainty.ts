import { variabilityRegions, type EnsembleAnalysis } from './ensembleAnalysis';
import type { ResidueRange } from '../types/af3';
import type { AgentAnalysisDataset, AnalysisFacts } from '../types/analysis';
import type { StructuralEnsembleComparison } from './structureComparison';

export type UncertaintyMetric = 'plddt' | 'pae' | 'disagreement';

export type UncertainRegion = {
  id: string;
  range: ResidueRange;
  metric: UncertaintyMetric;
  metricLabel: string;
  value: number;
  valueLabel: string;
  severity: 'high' | 'moderate' | 'low';
  whyItMatters: string;
  detail: string;
  disagreementSource?: 'ensemble-centered' | 'reference-relative-fallback';
};

function overlaps(left: ResidueRange, right: ResidueRange) {
  return left.chainId === right.chainId && left.start <= right.end && right.start <= left.end;
}

function relevance(range: ResidueRange, facts: AnalysisFacts, dataset?: AgentAnalysisDataset) {
  const activeInterfaceRanges = dataset?.consensusInterfaces.find((item) => (
    facts.primaryInterface && item.chainA === facts.primaryInterface.chainA && item.chainB === facts.primaryInterface.chainB
  ))?.activeContactRanges ?? [];
  if (activeInterfaceRanges.some((candidate) => overlaps(range, candidate))) return 'Near the primary interface; uncertainty can change the interaction hypothesis.';
  const domain = facts.domains.find((candidate) => overlaps(range, candidate));
  if (domain) return `Overlaps ${domain.label}; uncertainty may affect interpretation of this structural region.`;
  const chain = facts.chainRanges.find((candidate) => candidate.chainId === range.chainId);
  if (chain && (range.start <= chain.start + 8 || range.end >= chain.end - 8)) return 'Chain terminus; assess its confidence and whether it contacts another molecule.';
  return 'Local uncertainty is away from the main interface but can affect residue-level interpretation.';
}

function contiguousDisagreement(comparison?: StructuralEnsembleComparison) {
  if (!comparison?.assessable) return [];
  const byResidue = new Map<string, { chainId: string; residueNumber: number; values: number[] }>();
  comparison.models.filter((model) => model.predictionId !== comparison.referencePredictionId).forEach((model) => {
    model.residueDisplacements.forEach((item) => {
      const entry = byResidue.get(item.key) ?? { chainId: item.chainId, residueNumber: item.residueNumber, values: [] };
      entry.values.push(item.displacement);
      byResidue.set(item.key, entry);
    });
  });
  const residues = [...byResidue.values()].map((item) => ({
    chainId: item.chainId,
    residueNumber: item.residueNumber,
    displacement: item.values.reduce((sum, value) => sum + value, 0) / item.values.length,
  })).filter((item) => item.displacement >= 1).sort((left, right) => left.chainId.localeCompare(right.chainId) || left.residueNumber - right.residueNumber);
  const segments: Array<{ range: ResidueRange; values: number[] }> = [];
  residues.forEach((residue) => {
    const previous = segments.at(-1);
    if (previous && previous.range.chainId === residue.chainId && residue.residueNumber <= previous.range.end + 1) {
      previous.range.end = residue.residueNumber;
      previous.values.push(residue.displacement);
    } else {
      segments.push({ range: { chainId: residue.chainId, start: residue.residueNumber, end: residue.residueNumber }, values: [residue.displacement] });
    }
  });
  return segments.filter((segment) => segment.values.length >= 2).map((segment) => ({
    range: segment.range,
    mean: segment.values.reduce((sum, value) => sum + value, 0) / segment.values.length,
  })).sort((left, right) => right.mean - left.mean);
}

export function buildUncertainRegions(
  metric: UncertaintyMetric,
  facts: AnalysisFacts,
  dataset?: AgentAnalysisDataset,
  comparison?: StructuralEnsembleComparison,
  ensemble?: EnsembleAnalysis,
): UncertainRegion[] {
  if (metric === 'plddt') return facts.lowConfidenceRegions.slice(0, 8).map((region) => {
    const range = { chainId: region.chainId, start: region.start, end: region.end };
    const severity = region.meanPlddt < 50 ? 'high' : region.meanPlddt < 70 ? 'moderate' : 'low';
    return {
      id: `plddt:${region.chainId}:${region.start}-${region.end}`,
      range,
      metric,
      metricLabel: 'Mean pLDDT',
      value: region.meanPlddt,
      valueLabel: `${Math.round(region.meanPlddt)} · ${severity === 'high' ? 'very low' : severity === 'moderate' ? 'low' : 'confident'}`,
      severity,
      whyItMatters: relevance(range, facts, dataset),
      detail: 'pLDDT describes local coordinate confidence, not whether the whole chain or interface is correctly placed.',
    };
  });

  if (metric === 'pae') return [...facts.domains]
    .filter((domain) => domain.meanInternalPae !== null)
    .sort((left, right) => (right.meanInternalPae ?? 0) - (left.meanInternalPae ?? 0))
    .slice(0, 8)
    .map((domain) => {
      const range = { chainId: domain.chainId, start: domain.start, end: domain.end };
      const value = domain.meanInternalPae ?? 0;
      const severity = value >= 15 ? 'high' : value >= 8 ? 'moderate' : 'low';
      return {
        id: `pae:${domain.id}`,
        range,
        metric,
        metricLabel: 'Internal PAE',
        value,
        valueLabel: `${value.toFixed(1)} Å · ${severity} uncertainty`,
        severity,
        whyItMatters: relevance(range, facts, dataset),
        detail: 'PAE describes uncertainty in relative residue placement; high relative-placement uncertainty can coexist with locally confident residues.',
      };
    });

  const centered = ensemble?.variability.some(r => r.variability !== null) ?? false;
  const regions = centered ? variabilityRegions(ensemble!.variability).map(r => ({ range: { chainId:r.chainId,start:r.start,end:r.end }, mean:r.meanVariability })) : contiguousDisagreement(comparison);
  return regions.slice(0, 8).map(({ range, mean }) => {
    const severity = mean >= 3 ? 'high' : mean >= 1.5 ? 'moderate' : 'low';
    return {
      id: `disagreement:${range.chainId}:${range.start}-${range.end}`,
      range,
      metric,
      metricLabel: centered ? 'Prediction variability' : 'Mean reference displacement',
      disagreementSource: centered ? 'ensemble-centered' : 'reference-relative-fallback',
      value: mean,
      valueLabel: `${mean.toFixed(1)} Å · ${severity} disagreement`,
      severity,
      whyItMatters: relevance(range, facts, dataset),
      detail: centered ? `RMS distance to the ensemble mean after alignment by ${ensemble!.anchorLabel}; averaged across the region. Not molecular dynamics.` : 'Fallback: mean displacement from the reference after backbone alignment across distinct coordinate predictions. Not molecular dynamics.',
    };
  });
}
