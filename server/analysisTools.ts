import { zodResponsesFunction } from 'openai/helpers/zod';
import { z } from 'zod';
import type { AgentAnalysisDataset, AgentToolName, AgentTraceStep, AnalysisFacts, EvidenceRef } from '../src/types/analysis';
import { buildEvidenceCatalog } from '../src/lib/analysis';
import { sameInterface } from '../src/lib/assistantDiscussion';

type ToolObservation = {
  ok: boolean;
  tool: AgentToolName;
  summary: string;
  data: unknown;
  availableEvidenceRefs: EvidenceRef[];
};

type ToolExecution = {
  output: string;
  step: AgentTraceStep;
};

const OverallArgsSchema = z.object({ predictionId: z.string().min(1).max(120) });
const InterfaceArgsSchema = z.object({
  predictionId: z.string().min(1).max(120),
  chainA: z.string().min(1).max(12),
  chainB: z.string().min(1).max(12),
});
const UncertainArgsSchema = z.object({
  predictionId: z.string().min(1).max(120),
  metric: z.enum(['plddt', 'pae']),
});
const SelectionArgsSchema = z.object({ predictionId: z.string().min(1).max(120) });
const CompareArgsSchema = z.object({
  predictionIds: z.array(z.string().min(1).max(120)).max(8),
  metrics: z.array(z.enum(['ranking_score', 'ptm', 'iptm', 'clash_status'])).min(1).max(4),
});
const ConsensusArgsSchema = z.object({
  chainA: z.string().min(1).max(12),
  chainB: z.string().min(1).max(12),
});
const ContactEvidenceArgsSchema=InterfaceArgsSchema.extend({residueA:z.string().max(40).nullable(),residueB:z.string().max(40).nullable()});
const CoverageArgsSchema=z.object({scope:z.literal('loaded_data')});

function formatNumber(value: number | null, digits = 2) {
  return value === null ? '—' : value.toFixed(digits);
}

function observation(
  tool: AgentToolName,
  summary: string,
  data: unknown,
  evidenceRefs: EvidenceRef[] = [],
  ok = true,
): ToolObservation {
  return { ok, tool, summary, data, availableEvidenceRefs: evidenceRefs };
}

function failure(tool: AgentToolName, summary: string) {
  return observation(tool, summary, null, [], false);
}

function titleFor(tool: AgentToolName) {
  const titles: Record<AgentToolName, string> = {
    inspect_input_conditions:'Checked AF3 MSA, templates and input conditions',
    inspect_data_coverage:'Checked source-file and model coverage',
    inspect_contact_evidence:'Compared contact probability, coordinates and confidence',
    inspect_overall_confidence: 'Checked overall confidence',
    inspect_interface: 'Inspected interface evidence',
    find_uncertain_regions: 'Located uncertain regions',
    inspect_selected_region: 'Inspected the selected region',
    compare_predictions: 'Compared loaded predictions',
    compare_interface_consistency: 'Checked interface consistency',
  };
  return titles[tool];
}

export function buildAnalysisTools(dataset: AgentAnalysisDataset, activeFacts: AnalysisFacts) {
  const activePredictionId = dataset.activePredictionId;
  const evidenceCatalog = buildEvidenceCatalog(activeFacts, dataset);
  const tools = [
    zodResponsesFunction({name:'inspect_input_conditions',description:'Read source-backed AF3 input context: available/empty/missing paired and unpaired MSA, aligned and unique sequence counts, template query coverage, declared modifications/bonds and custom chemistry. Counts are descriptive, not Neff or independent evolutionary support. Templates are not structurally validated. Missing input fields are unknown, not zero.',parameters:CoverageArgsSchema}),
    zodResponsesFunction({name:'inspect_data_coverage',description:'Report imported-file coverage and exact model/interface analysis scope. Files merely retained have not been scientifically analyzed. Original source contents remain local.',parameters:CoverageArgsSchema}),
    zodResponsesFunction({name:'inspect_contact_evidence',description:'Read joint residue-pair observations for a chain pair: coordinate heavy-atom distance/contact, AF3 contact_probs (representative atom 8 Å), directional PAE and local pLDDT, with original source paths and full-versus-sampled coverage. Use null residueA/residueB to inspect the bounded sample. Missing rows are unavailable, never no-contact evidence.',parameters:ContactEvidenceArgsSchema}),
    zodResponsesFunction({
      name: 'inspect_overall_confidence',
      description: 'Read ranking score, pTM, overall ipTM, clash status, and confidence availability for one loaded prediction. Returns {ok, summary, data, availableEvidenceRefs}.',
      parameters: OverallArgsSchema,
    }),
    zodResponsesFunction({
      name: 'inspect_interface',
      description: 'Read deterministic ipTM, reciprocal PAE, low-PAE fraction, and coordinate-contact counts for one chain pair in one prediction. Returns an error observation when the pair is unavailable.',
      parameters: InterfaceArgsSchema,
    }),
    zodResponsesFunction({
      name: 'find_uncertain_regions',
      description: 'Find the weakest local pLDDT regions or the most uncertain PAE-derived structural regions for one prediction.',
      parameters: UncertainArgsSchema,
    }),
    zodResponsesFunction({
      name: 'inspect_selected_region',
      description: 'Read the active 3D selection, exact atom/residue identities, mapped token pLDDT with coverage, selected PAE, and separate measurement context. Selection is captured when the question is submitted. Missing confidence is unavailable, never zero.',
      parameters: SelectionArgsSchema,
    }),
    zodResponsesFunction({
      name: 'compare_predictions',
      description: 'Compare selected deterministic summary metrics across specific loaded prediction IDs. Use an empty predictionIds array to compare all loaded predictions.',
      parameters: CompareArgsSchema,
    }),
    zodResponsesFunction({
      name: 'compare_interface_consistency',
      description: 'Compare one chain-pair interface across loaded predictions using confidence support and coordinate-contact overlap. Reproducibility is unavailable without multiple distinct coordinate sets. Coordinate distinctness does not establish statistical independence; contact overlap does not measure whole-chain orientation.',
      parameters: ConsensusArgsSchema,
    }),
  ];
  let stepCount = 0;

  const execute = (name: string, rawArguments: string): ToolExecution => {
    let result: ToolObservation;
    try {
      const parsed = JSON.parse(rawArguments) as unknown;
      if(name==='inspect_input_conditions'){
        CoverageArgsSchema.parse(parsed);
        const input=dataset.inputConditions;
        result=input?.entries.length?observation(name,`${input.entries.length}/${input.totalInputCount} imported input records inspected.`,{...input,limitations:'MSA counts are not Neff or phylogenetic independence. Query coverage counts supplied template mapping indices, not validated template quality. Bond/modification counts describe declarations, not observed geometry. Missing fields are unavailable, not zero.'},['input_conditions']):failure(name,'No imported AF3 input-condition record is available. A missing request/data JSON does not establish absence of MSA, templates or modifications.');
      } else if(name==='inspect_data_coverage'){
        CoverageArgsSchema.parse(parsed);
        result=observation(name,`${dataset.predictionCount}/${dataset.coverage?.totalPredictionCount ?? dataset.predictionCount} models in analysis; source-file coverage ${dataset.fileCoverage?'recorded':'unavailable'}.`,{models:dataset.coverage,files:dataset.fileCoverage??null,limitations:'Only loaded files can be analyzed. Retained files are not analyzed. Interface and residue samples may be bounded.'},['dataset_coverage']);
      } else if(name==='inspect_contact_evidence'){
        const args=ContactEvidenceArgsSchema.parse(parsed);
        const modelIndex=dataset.predictions.findIndex(model=>model.predictionId===args.predictionId), model=dataset.predictions[modelIndex];
        const pairIndex=model?.interfaces.findIndex(pair=>pair.chainA===args.chainA&&pair.chainB===args.chainB||pair.chainA===args.chainB&&pair.chainB===args.chainA);
        const pair=pairIndex==null||pairIndex<0?undefined:model?.interfaces[pairIndex];
        const joint=pair?.contactEvidence;
        const reversed=pair?.chainA!==args.chainA;
        const rows=joint?.samples.filter(row=>(!args.residueA||(reversed?row.residueB:row.residueA)===args.residueA)&&(!args.residueB||(reversed?row.residueA:row.residueB)===args.residueB))??[];
        if(!joint||!joint.tokenPairCount)result=failure(name,'Joint token-pair evidence is unavailable for this model and chain pair.');
        else if((args.residueA||args.residueB)&&!rows.length)result=failure(name,'Requested residues are outside the captured sample; select this residue pair in the viewer and analyze it. No absence of contact can be inferred.');
        else result=observation(name,`${model.label} ${pair!.chainA}–${pair!.chainB}: ${joint.mappedTokenPairCount}/${joint.tokenPairCount} token pairs mapped; ${rows.length} sampled rows.`,{...joint,chainA:pair!.chainA,chainB:pair!.chainB,samples:rows,definitions:'Rows use the returned chainA/chainB order. Coordinate contact is polymer heavy-atom distance ≤5 Å. AF3 contact probability uses representative-atom distance 8 Å; differing definitions do not by themselves imply contradictory evidence. Atom-mean pLDDT is an aggregate, not an atom-specific confidence.'},[`interface_joint:${modelIndex}:${pairIndex}`]);
      } else if (name === 'inspect_overall_confidence') {
        const args = OverallArgsSchema.parse(parsed);
        const prediction = dataset.predictions.find((item) => item.predictionId === args.predictionId);
        if (!prediction) result = failure(name, `Prediction ${args.predictionId} is not loaded.`);
        else {
          const evidenceRefs: EvidenceRef[] = prediction.predictionId === activePredictionId
            ? ['ranking_score', 'overall_ptm', 'overall_iptm', 'clash_status']
            : [];
          result = observation(name,
            `${prediction.label}: rank ${formatNumber(prediction.rankingScore, 3)}, pTM ${formatNumber(prediction.ptm)}, ipTM ${formatNumber(prediction.iptm)}, clash ${prediction.hasClash === null ? '—' : prediction.hasClash ? 'flagged' : 'not flagged'}.`,
            {
              predictionId: prediction.predictionId,
              label: prediction.label,
              summaryDetails: prediction.summaryDetails,
              rankingScore: prediction.rankingScore,
              ptm: prediction.ptm,
              iptm: prediction.iptm,
              hasClash: prediction.hasClash,
              hasPae: prediction.hasPae,
              hasPlddt: prediction.hasPlddt,
            }, evidenceRefs);
        }
      } else if (name === 'inspect_interface') {
        const args = InterfaceArgsSchema.parse(parsed);
        const prediction = dataset.predictions.find((item) => item.predictionId === args.predictionId);
        const interfaceFact = prediction?.interfaces.find((item) =>
          item.chainA === args.chainA && item.chainB === args.chainB
          || item.chainA === args.chainB && item.chainB === args.chainA);
        if (!prediction) result = failure(name, `Prediction ${args.predictionId} is not loaded.`);
        else if (!interfaceFact) result = failure(name, `Interface ${args.chainA}–${args.chainB} is not available in ${prediction.label}.`);
        else {
          const isActivePrimary = prediction.predictionId === activePredictionId
            && Boolean(activeFacts.primaryInterface && sameInterface(activeFacts.primaryInterface, interfaceFact));
          result = observation(name,
            `${prediction.label} ${interfaceFact.chainA}–${interfaceFact.chainB}: ipTM ${formatNumber(interfaceFact.iptm)}, reciprocal median PAE ${interfaceFact.paeMedian === null ? '—' : `${interfaceFact.paeMedian.toFixed(1)} Å`}, ${interfaceFact.contactCount === null ? 'coordinate contacts unavailable' : `${interfaceFact.contactCount} residue contacts`}.`,
            interfaceFact,
            [...(isActivePrimary ? ['primary_interface_iptm', 'primary_interface_pae', 'primary_interface_contacts'] as EvidenceRef[] : []),
              ...(interfaceFact.contactEvidence?.tokenPairCount ? [`interface_joint:${dataset.predictions.indexOf(prediction)}:${prediction.interfaces.indexOf(interfaceFact)}` as EvidenceRef] : [])]);
        }
      } else if (name === 'find_uncertain_regions') {
        const args = UncertainArgsSchema.parse(parsed);
        const prediction = dataset.predictions.find((item) => item.predictionId === args.predictionId);
        if (!prediction) result = failure(name, `Prediction ${args.predictionId} is not loaded.`);
        else if (args.metric === 'plddt') {
          const regions = prediction.lowConfidenceRegions;
          result = observation(name,
            regions.length ? `${prediction.label}: ${regions.length} low-pLDDT region${regions.length === 1 ? '' : 's'}; weakest is ${regions[0].chainId} ${regions[0].start}–${regions[0].end} at mean ${Math.round(regions[0].meanPlddt)}.` : `${prediction.label}: no contiguous low-pLDDT region was detected.`,
            { metric: args.metric, regions },
            prediction.predictionId === activePredictionId && regions.length ? ['lowest_confidence_region'] : []);
        } else {
          const regions = [...prediction.domains]
            .filter((item) => item.meanInternalPae !== null)
            .sort((left, right) => (right.meanInternalPae ?? 0) - (left.meanInternalPae ?? 0))
            .slice(0, 4);
          result = observation(name,
            regions.length ? `${prediction.label}: highest internal PAE is ${regions[0].label} at ${regions[0].meanInternalPae?.toFixed(1)} Å.` : `${prediction.label}: no PAE-derived structural-region summary is available.`,
            { metric: args.metric, regions });
        }
      } else if (name === 'inspect_selected_region') {
        const args = SelectionArgsSchema.parse(parsed);
        const prediction = dataset.predictions.find((item) => item.predictionId === args.predictionId);
        if (!prediction) result = failure(name, `Prediction ${args.predictionId} is not loaded.`);
        else if (args.predictionId === activePredictionId && activeFacts.structureSelection) {
          const selected = activeFacts.structureSelection;
          const catalog = buildEvidenceCatalog(activeFacts);
          const refs = (['active_structure_selection', 'active_selection_plddt', 'active_selection_pae', 'active_structure_measurement'] as EvidenceRef[]).filter(ref => catalog.has(ref));
          result = observation(name,
            `${prediction.label}: ${selected.label}. ${selected.plddt ? `Mapped token mean pLDDT ${selected.plddt.mean.toFixed(1)} (${selected.plddt.count}/${selected.tokenCount} tokens).` : 'Mapped pLDDT unavailable.'}`,
            { structureSelection: selected, pae: activeFacts.selection, separateMeasurement: activeFacts.structureMeasurement ?? null, limitation: 'Measurement endpoints may differ from the active selection. pLDDT is token-level, not atom-specific; missing mappings limit coverage. Confidence does not establish binding or function.' }, refs);
        }
        else if (!prediction.selection) result = failure(name, `No PAE region is selected for ${prediction.label}.`);
        else result = observation(name,
          `${prediction.label}: ${prediction.selection.label}, reciprocal median PAE ${formatNumber(prediction.selection.medianPae, 1)} Å.`,
          prediction.selection,
          prediction.predictionId === activePredictionId ? ['active_selection_pae'] : []);
      } else if (name === 'compare_predictions') {
        const args = CompareArgsSchema.parse(parsed);
        const selected = args.predictionIds.length
          ? [...new Set(args.predictionIds)].map((id) => dataset.predictions.find((item) => item.predictionId === id)).filter((item): item is AgentAnalysisDataset['predictions'][number] => Boolean(item))
          : dataset.predictions;
        const unknownIds = args.predictionIds.filter((id) => !dataset.predictions.some((item) => item.predictionId === id));
        if (unknownIds.length) result = failure(name, `Predictions are not loaded: ${unknownIds.join(', ')}.`);
        else if (selected.length < 2) result = failure(name, 'At least two loaded predictions are required for comparison.');
        else {
          const displayed = selected.length>64 ? [...selected.filter(item=>item.predictionId!==activePredictionId).slice(0,63),...selected.filter(item=>item.predictionId===activePredictionId)].slice(0,64) : selected;
          const rows = displayed.map((item) => ({
            predictionId: item.predictionId,
            label: item.label,
            seed: item.seed,
            sample: item.sample,
            ...Object.fromEntries(args.metrics.map((metric) => [metric, metric === 'ranking_score' ? item.rankingScore : metric === 'clash_status' ? item.hasClash : item[metric]])),
          }));
          result = observation(name,
            `Compared ${selected.length} predictions across ${args.metrics.join(', ')}.`,
            { metrics: args.metrics, predictions: rows, rowCoverage:{total:selected.length,shown:rows.length,policy:'up to 64 rows, active model included; query IDs for omitted rows'}, metricRanges:Object.fromEntries(args.metrics.filter(metric=>metric!=='clash_status').map(metric=>{
              const values=selected.map(item=>metric==='ranking_score'?item.rankingScore:item[metric as 'iptm'|'ptm']).filter((value):value is number=>value!==null&&Number.isFinite(value));
              return [metric,{assessed:values.length,min:values.length?Math.min(...values):null,max:values.length?Math.max(...values):null,scope:'all selected models'}];
            })), ensemble: dataset.ensemble ? { ...dataset.ensemble, scope: 'All loaded predictions; not restricted by this tool’s predictionIds filter.' } : undefined },
            selected.length === dataset.predictions.length ? ['ensemble_metric_comparison', ...(dataset.ensemble ? ['ensemble_structural_analysis' as const, ...(dataset.ensemble.strongestContactPersistence.length ? ['ensemble_contact_persistence' as const] : [])] : [])] : []);
        }
      } else if (name === 'compare_interface_consistency') {
        const args = ConsensusArgsSchema.parse(parsed);
        const consensus = dataset.consensusInterfaces.find((item) =>
          item.chainA === args.chainA && item.chainB === args.chainB
          || item.chainA === args.chainB && item.chainB === args.chainA);
        if (!consensus) result = failure(name, `Interface ${args.chainA}–${args.chainB} is not available.`);
        else if (!consensus.reproducibilityAssessable) result = observation(name,
          `${consensus.chainA}–${consensus.chainB}: interface reproducibility cannot be assessed because distinct coordinate predictions are unavailable.`,
          consensus, []);
        else result = observation(name,
          `${consensus.chainA}–${consensus.chainB}: ${consensus.similarContactCount}/${consensus.contactComparableCount} coordinate models have similar contacts; median contact overlap ${Math.round((consensus.medianContactJaccard ?? 0) * 100)}%; confidence-supported ${consensus.confidenceSupportedCount}/${consensus.confidenceEvaluatedCount}.`,
          consensus,
          activeFacts.primaryInterface && sameInterface(activeFacts.primaryInterface, consensus)
            ? ['primary_interface_consensus'] : []);
      } else {
        result = failure('inspect_overall_confidence', `Unknown analysis tool: ${name}.`);
      }
    } catch {
      const known = tools.some((tool) => tool.name === name) ? name as AgentToolName : 'inspect_overall_confidence';
      result = failure(known, `Invalid arguments for ${name}.`);
    }

    result.availableEvidenceRefs = result.availableEvidenceRefs.filter(ref => evidenceCatalog.has(ref));
    return {
      output: JSON.stringify(result),
      step: {
        id: `${result.tool}-${++stepCount}`,
        tool: result.tool,
        title: titleFor(result.tool),
        observation: result.summary,
        evidenceRefs: result.availableEvidenceRefs,
      },
    };
  };

  return { tools, execute };
}
