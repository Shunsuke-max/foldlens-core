import type { AF3Result } from '../types/af3';
import type { FindingRun } from '../types/findings';
import { buildAnalysisFacts } from './analysis';
import { buildCompleteAnalysisDataset } from './agentDataset';
import { inferDomains } from './domains';
import { buildFindingRun, isFindingRunCurrent } from './findings';
import { buildDeterministicStructuralEnsembleComparison, buildStructuralEnsembleComparison } from './structureComparison';
import { buildUncertainRegions, type UncertaintyMetric } from './uncertainty';

/**
 * Runs the exact deterministic pipeline shared by the product UI and the
 * offline scientific-calibration runner.
 */
export function buildAutomaticAnalysis(
  result: AF3Result,
  restoredFindingRun?: FindingRun,
  options: { includeTransformedCif?: boolean } = {},
) {
  const restoredIsCurrent = isFindingRunCurrent(result, restoredFindingRun);
  if (restoredIsCurrent) {
    const referencePrediction = result.predictions.find((item) => item.id === restoredFindingRun.referencePredictionId) ?? result.predictions[0];
    const dataset = buildCompleteAnalysisDataset(result, referencePrediction);
    const primaryInterface = [...dataset.consensusInterfaces].sort((left, right) => (
      Number(right.reproducibilityAssessable) - Number(left.reproducibilityAssessable)
      || (right.medianContactJaccard ?? -1) - (left.medianContactJaccard ?? -1)
      || right.contactComparableCount - left.contactComparableCount
      || `${left.chainA}-${left.chainB}`.localeCompare(`${right.chainA}-${right.chainB}`)
    ))[0];
    const interfaceChains = primaryInterface ? [primaryInterface.chainA, primaryInterface.chainB] as [string, string] : undefined;
    const comparison = buildStructuralEnsembleComparison(result, referencePrediction, interfaceChains, options);
    const facts = buildAnalysisFacts(result, referencePrediction, null, inferDomains(result, referencePrediction));
    const regions = (['plddt', 'pae', 'disagreement'] as UncertaintyMetric[])
      .flatMap((metric) => buildUncertainRegions(metric, facts, dataset, comparison))
      .filter((region, index, all) => all.findIndex((candidate) => candidate.id === region.id) === index);
    return { comparison, dataset, referencePrediction, interfaceChains, regions, run: restoredFindingRun };
  }

  const baseComparison = buildDeterministicStructuralEnsembleComparison(result, undefined, { includeTransformedCif: false });
  const baseReference = result.predictions.find((item) => item.id === baseComparison.referencePredictionId) ?? result.predictions[0];
  const preliminaryDataset = buildCompleteAnalysisDataset(result, baseReference);
  const primaryInterface = [...preliminaryDataset.consensusInterfaces].sort((left, right) => (
    Number(right.reproducibilityAssessable) - Number(left.reproducibilityAssessable)
    || (right.medianContactJaccard ?? -1) - (left.medianContactJaccard ?? -1)
    || right.contactComparableCount - left.contactComparableCount
    || `${left.chainA}-${left.chainB}`.localeCompare(`${right.chainA}-${right.chainB}`)
  ))[0];
  const interfaceChains = primaryInterface ? [primaryInterface.chainA, primaryInterface.chainB] as [string, string] : undefined;
  // Interface metrics do not participate in deterministic reference ranking.
  // Reuse the already selected reference instead of repeating the N×N medoid scan.
  const comparison = buildStructuralEnsembleComparison(result, baseReference, interfaceChains, options);
  const referencePrediction = baseReference;
  const dataset = preliminaryDataset;
  const facts = buildAnalysisFacts(result, referencePrediction, null, inferDomains(result, referencePrediction));
  const regions = (['plddt', 'pae', 'disagreement'] as UncertaintyMetric[])
    .flatMap((metric) => buildUncertainRegions(metric, facts, dataset, comparison))
    .filter((region, index, all) => all.findIndex((candidate) => candidate.id === region.id) === index);
  return {
    comparison,
    dataset,
    referencePrediction,
    interfaceChains,
    regions,
    run: buildFindingRun({ result, dataset, comparison, uncertainRegions: regions }),
  };
}

export type AutomaticAnalysis = ReturnType<typeof buildAutomaticAnalysis>;
