import { selectionAxisIndices } from './pae';
import type { EnsembleAnalysisFacts } from '../types/ensemble';
import { backboneMap, predictionCoordinateFingerprint, resolvePartialChainCorrespondence } from './structureComparison';
import type { AF3Result, Prediction, Selection } from '../types/af3';
import type { AgentAnalysisDataset, AgentInterfaceFact, AgentPredictionFacts, ConsensusInterfaceFact } from '../types/analysis';
import { buildAnalysisFacts, buildInterfaceFact } from './analysis';
import { analyzeInterfaceContacts, assessedContactJaccard, type InterfaceContactAnalysis } from './interfaceContacts';
import { buildContactEvidence } from './contactEvidence';
import { buildInputConditions } from './af3InputEvidence';

const SIMILAR_INTERFACE_JACCARD = 0.5;
const MAX_AGENT_INTERFACES = 12;
type ContactMap = ReturnType<typeof analyzeInterfaceContacts>;
const contactCache = new WeakMap<Prediction, { cif: string; contextSignature: string; contacts: ContactMap }>();

function pairKey(chainA: string, chainB: string): string {
  return `${chainA}\u0000${chainB}`;
}

function median(values: Array<number | null>) {
  const finite = values.filter((value): value is number => value !== null && Number.isFinite(value)).sort((a, b) => a - b);
  if (!finite.length) return null;
  const middle = Math.floor(finite.length / 2);
  return finite.length % 2 ? finite[middle] : (finite[middle - 1] + finite[middle]) / 2;
}

function consensusContactSignature(signatures: Array<{ predictionId: string; contact: InterfaceContactAnalysis }>) {
  return [...signatures].filter(item => item.contact.signature.length > 0).sort((left, right) => {
    const leftMedian = median(signatures.map((item) => assessedContactJaccard(left.contact, item.contact))) ?? -1;
    const rightMedian = median(signatures.map((item) => assessedContactJaccard(right.contact, item.contact))) ?? -1;
    if (leftMedian !== rightMedian) return rightMedian - leftMedian;
    return left.predictionId.localeCompare(right.predictionId);
  })[0];
}

function chainContext(result: AF3Result) {
  const preferred = result.chains.filter((chain) => chain.kind !== 'ligand').map((chain) => chain.id);
  const fallback = result.predictions.flatMap((prediction) => prediction.summary.chainIds ?? prediction.confidence?.tokenChainIds ?? []);
  // A known monomer is still the full polymer context. Ligand IDs in summary
  // fallback must not change coordinate identities just to manufacture pairs.
  const ids = [...new Set(preferred.length ? preferred : fallback)];
  const pairs: Array<[string, string]> = [];
  for (let left = 0; left < ids.length; left += 1) {
    for (let right = left + 1; right < ids.length; right += 1) pairs.push([ids[left], ids[right]]);
  }
  return { chainIds: ids, pairs };
}

function confidenceSupportsInterface(fact: AgentInterfaceFact) {
  const checks: boolean[] = [];
  if (fact.iptm !== null) checks.push(fact.iptm >= 0.6);
  if (fact.paeMedian !== null) checks.push(fact.paeMedian <= 10);
  return checks.length > 0 && checks.every(Boolean);
}

function contactsFor(prediction: Prediction, pairs: Array<[string, string]>, chainIds: string[]): ContactMap {
  // A request budget changes which pairs are reported, never how IDs are read.
  // Include the full context when reusing a Prediction across result wrappers.
  const contextSignature = JSON.stringify([pairs, chainIds]);
  const cached = contactCache.get(prediction);
  if (cached?.cif === prediction.cif && cached.contextSignature === contextSignature) return cached.contacts;
  const contacts = analyzeInterfaceContacts(prediction.cif, pairs, undefined, chainIds);
  contactCache.set(prediction, { cif: prediction.cif, contextSignature, contacts });
  return contacts;
}

export function buildAgentAnalysisDataset(
  result: AF3Result,
  activePrediction: Prediction,
  selection: Selection,
  options?: { maxPredictions?: number; maxInterfaces?: number; ensemble?: EnsembleAnalysisFacts; focusedInterface?: [string, string]; selectedResidueKeys?: string[] },
): AgentAnalysisDataset {
  if (!result.predictions.some(item => item.id === activePrediction.id)) throw new Error('The selected model does not belong to this result.');
  const { chainIds, pairs: allPairs } = chainContext(result);
  const tokenCount = activePrediction.confidence?.tokenChainIds?.length ?? activePrediction.confidence?.pae?.length ?? 0;
  const selectedTokens = new Set(selection ? [...selectionAxisIndices(selection, 'x', tokenCount), ...selectionAxisIndices(selection, 'y', tokenCount)] : []);
  const selectedChains = new Set((activePrediction.confidence?.tokenResidues ?? []).filter(token => selectedTokens.has(token.tokenIndex)).map(token => token.chainId));
  const focus = options?.focusedInterface;
  const priority = (pair: [string,string]) => focus && pair.includes(focus[0]) && pair.includes(focus[1]) ? 2 : Number(selectedChains.has(pair[0]) && selectedChains.has(pair[1]));
  const pairs = [...allPairs].sort((a, b) => priority(b) - priority(a))
    .slice(0, options?.maxInterfaces ?? MAX_AGENT_INTERFACES);
  const limit = Math.max(1, options?.maxPredictions ?? result.predictions.length);
  const includedPredictions = result.predictions.slice(0, limit);
  if (!includedPredictions.some(item => item.id === activePrediction.id)) includedPredictions[includedPredictions.length - 1] = activePrediction;
  const contactByPrediction = new Map<string, ReturnType<typeof analyzeInterfaceContacts>>();
  const predictions: AgentPredictionFacts[] = includedPredictions.map((prediction) => {
    const facts = buildAnalysisFacts(result, prediction, prediction.id === activePrediction.id ? selection : null, undefined, focus);
    const contacts = contactsFor(prediction, pairs, chainIds);
    contactByPrediction.set(prediction.id, contacts);
    const interfaces = pairs.map(([chainA, chainB]): AgentInterfaceFact => {
      const measured = buildInterfaceFact(prediction, chainA, chainB);
      const contact = contacts.get(pairKey(chainA, chainB));
      return {
        ...(facts.primaryInterface && ((facts.primaryInterface.chainA === chainA && facts.primaryInterface.chainB === chainB) || (facts.primaryInterface.chainA === chainB && facts.primaryInterface.chainB === chainA))
          ? { contactEvidence: buildContactEvidence(prediction, chainA, chainB, contact, prediction.id === activePrediction.id ? 8 : 2, prediction.id === activePrediction.id ? options?.selectedResidueKeys : []) } : {}),
        chainA,
        chainB,
        iptm: measured?.iptm ?? null,
        paeMin: measured?.paeMin ?? null,
        paeMedian: measured?.paeMedian ?? null,
        paeMean: measured?.paeMean ?? null,
        paeForwardMean: measured?.paeForwardMean ?? null,
        paeReverseMean: measured?.paeReverseMean ?? null,
        lowPaeFraction: measured?.lowPaeFraction ?? null,
        contactCount: prediction.cif.trim() && contact?.available !== false ? contact?.contactCount ?? null : null,
        contactingResidueCountA: prediction.cif.trim() && contact?.available !== false ? contact?.contactingResidueCountA ?? null : null,
        contactingResidueCountB: prediction.cif.trim() && contact?.available !== false ? contact?.contactingResidueCountB ?? null : null,
        // Viewer ranges are only needed for the active model. Keeping them out of
        // comparison models bounds the browser-to-server request without sending coordinates.
        contactResidueRanges: prediction.id === activePrediction.id ? (contact?.residueRanges ?? []).slice(0, 32) : [],
      };
    });
    return {
      predictionId: prediction.id,
      summaryDetails: {source:prediction.sourceFiles?.summary ?? null,fractionDisordered:prediction.summary.fractionDisordered ?? null,
        omittedChainCount:Math.max(0,(prediction.summary.chainIds?.length ?? 0)-64),
        chains:(prediction.summary.chainIds ?? []).slice(0,64).map((chainId,index)=>({chainId,ptm:prediction.summary.chainPtm?.[index] ?? null,iptm:prediction.summary.chainIptm?.[index] ?? null}))},
      label: prediction.label,
      seed: prediction.seed ?? null,
      sample: prediction.sample ?? null,
      rankingScore: facts.rankingScore,
      ptm: facts.ptm,
      iptm: facts.iptm,
      hasClash: facts.hasClash,
      hasPae: facts.hasPae,
      hasPlddt: facts.hasPlddt,
      lowConfidenceRegions: facts.lowConfidenceRegions.slice(0, 8),
      domains: facts.domains.slice(0, 256),
      selection: facts.selection ? { ...facts.selection, residueRanges: facts.selection.residueRanges.slice(0, 16) } : null,
      interfaces,
    };
  });

  const independentCoordinateSetCount = new Set(
    includedPredictions.map((prediction) => predictionCoordinateFingerprint(prediction, chainIds)).filter(Boolean),
  ).size;
  const active = predictions.find((prediction) => prediction.predictionId === activePrediction.id) ?? predictions[0];
  const referenceBackbone = backboneMap(activePrediction.cif, chainIds).byResidue;
  const mappings = new Map(includedPredictions.map(prediction => {
    if (prediction.id === activePrediction.id) return [prediction.id, new Map(chainIds.map(id => [id, id]))] as const;
    const correspondence = resolvePartialChainCorrespondence(referenceBackbone, backboneMap(prediction.cif, chainIds).byResidue, chainIds);
    return [prediction.id, correspondence.assessable && !correspondence.ambiguous
      ? new Map(correspondence.mapping.map(item => [item.referenceChainId, item.movingChainId])) : new Map<string, string>()] as const;
  }));
  const consensusInterfaces: ConsensusInterfaceFact[] = pairs.map(([chainA, chainB]) => {
    const interfaceFacts = predictions.flatMap((prediction) => {
      const fact = prediction.interfaces.find((item) => item.chainA === chainA && item.chainB === chainB);
      return fact ? [fact] : [];
    });
    const confidenceEvaluated = interfaceFacts.filter((fact) => fact.iptm !== null || fact.paeMedian !== null);
    const signatures = includedPredictions.flatMap((prediction) => {
      const mapping = mappings.get(prediction.id)!;
      const a = mapping.get(chainA), b = mapping.get(chainB);
      if (!a || !b) return [];
      const contact = contactByPrediction.get(prediction.id)?.get(pairKey(a, b))
        ?? analyzeInterfaceContacts(prediction.cif, [[a, b]], undefined, chainIds).get(pairKey(a, b));
      return contact?.available ? [{ predictionId: prediction.id, contact }] : [];
    });
    const consensusSignature = consensusContactSignature(signatures);
    const overlaps = consensusSignature
      ? signatures.map((item) => assessedContactJaccard(consensusSignature.contact, item.contact)).filter((value): value is number => value !== null)
      : [];
    const reproducibilityAssessable = independentCoordinateSetCount > 1 && overlaps.length > 1;
    const activeInterface = active?.interfaces.find((item) => item.chainA === chainA && item.chainB === chainB);
    return {
      chainA,
      chainB,
      predictionCount: predictions.length,
      confidenceEvaluatedCount: confidenceEvaluated.length,
      confidenceSupportedCount: confidenceEvaluated.filter(confidenceSupportsInterface).length,
      contactComparableCount: consensusSignature ? overlaps.length : signatures.length,
      similarContactCount: reproducibilityAssessable ? overlaps.filter((value) => value >= SIMILAR_INTERFACE_JACCARD).length : null,
      medianContactJaccard: reproducibilityAssessable ? median(overlaps) : null,
      medianIptm: median(interfaceFacts.map((fact) => fact.iptm)),
      medianPae: median(interfaceFacts.map((fact) => fact.paeMedian)),
      reproducibilityAssessable,
      activeContactRanges: activeInterface?.contactResidueRanges.length
        ? activeInterface.contactResidueRanges
        : [],
    };
  });

  return {
    ...(result.artifacts ? { fileCoverage: { total:result.artifacts.length,used:result.artifacts.filter(file=>file.status==='used').length,
      retained:result.artifacts.filter(file=>file.status==='retained').length,unavailable:result.artifacts.filter(file=>file.status==='unavailable').length,
      kinds:[...new Set(result.artifacts.map(file=>file.kind))].map(kind=>({kind,count:result.artifacts!.filter(file=>file.kind===kind).length})) } } : {}),
    inputConditions: buildInputConditions(result.artifacts),
    coverage: {
      totalPredictionCount: result.predictions.length,
      omittedPredictionIds: result.predictions.filter(item => !includedPredictions.some(included => included.id === item.id)).map(item => item.id),
      totalInterfaceCount: allPairs.length,
      evaluatedInterfaceCount: pairs.length,
      selectionPolicy: 'active-model-and-selected-interface-first',
      coordinateIdentity: 'backbone-labels-xyz-0.001A; not seed independence',
      contactScope: 'polymer ATOM heavy atoms; ligands excluded',
    },
    ensemble: options?.ensemble,
    jobName: result.jobName,
    activePredictionId: active?.predictionId ?? activePrediction.id,
    predictionCount: predictions.length,
    independentCoordinateSetCount,
    predictions,
    consensusInterfaces,
  };
}

export function buildCompleteAnalysisDataset(
  result: AF3Result,
  referencePrediction: Prediction,
  selection: Selection = null,
) {
  return buildAgentAnalysisDataset(result, referencePrediction, selection, { maxPredictions: result.predictions.length, maxInterfaces: Number.POSITIVE_INFINITY });
}
