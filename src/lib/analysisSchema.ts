import { z } from 'zod';
import type { AgentAnalysisDataset, AnalysisFacts, AssistantResponse, EvidenceAction } from '../types/analysis';
import type { ResidueRange, Selection } from '../types/af3';
import { buildEvidenceCatalog } from './analysis';
import { selectionTargetKey } from './structureSelection';
import { MAX_IMPORTED_FILES } from './af3Artifacts';
import { InputConditionsSchema } from './af3InputEvidence';
import { MAX_STRUCTURE_KEY_LENGTH, MAX_SELECTION_TARGETS } from '../types/structure';

const identity = z.string().min(1).max(MAX_STRUCTURE_KEY_LENGTH);
const targetBase = { predictionId: z.string().min(1).max(120) };
export const EvidenceSelectionSchema = z.object({
  schemaVersion: z.literal(1), id: identity, name: z.string().max(400).optional(),
  targets: z.array(z.discriminatedUnion('kind', [
    z.object({ ...targetBase, kind: z.literal('chain'), chainKey: identity }),
    z.object({ ...targetBase, kind: z.literal('residue'), residueKey: identity }),
    z.object({ ...targetBase, kind: z.literal('ligandInstance'), residueKey: identity }),
    z.object({ ...targetBase, kind: z.literal('atom'), atomKey: identity }),
    z.object({ ...targetBase, kind: z.literal('residueRange'), chainKey: identity, startResidueKey: identity, endResidueKey: identity }),
  ])).min(1).max(MAX_SELECTION_TARGETS),
});

const StructureSelectionFactSchema = z.object({
  label: z.string().max(1000), targetCount: z.number().int().nonnegative(),
  selection: EvidenceSelectionSchema.optional(),
  atomCount: z.number().int().nonnegative().optional(), residueCount: z.number().int().nonnegative().optional(),
  mappedResidueCount: z.number().int().nonnegative().optional(), tokenCount: z.number().int().nonnegative().optional(),
  plddt: z.object({ mean: z.number().min(0).max(100), min: z.number().min(0).max(100), max: z.number().min(0).max(100), count: z.number().int().positive() }).nullable().optional(),
  source: z.string().max(2000).optional(),
  plddtSource: z.string().max(2000).optional(),
});

export const ResidueRangeSchema = z.object({
  chainId: z.string().min(1).max(12),
  start: z.number().int(),
  end: z.number().int(),
});

export const EvidenceActionSchema = z.object({
  type: z.enum(['show_interface', 'show_residues', 'show_selection', 'show_structure_selection', 'none']),
  structureSelection: EvidenceSelectionSchema.optional(),
  chainIds: z.array(z.string()).max(4),
  residueRanges: z.array(ResidueRangeSchema).max(8),
  selection: z.object({
    xIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
    yIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
    xStart: z.number().int().nonnegative(),
    xEnd: z.number().int().nonnegative(),
    yStart: z.number().int().nonnegative(),
    yEnd: z.number().int().nonnegative(),
  }).nullable(),
});

export const AssistantIntentSchema = z.enum([
  'overall_assessment',
  'interface_reliability',
  'selection_support',
  'regional_uncertainty',
  'structural_region_priority',
  'clash_review',
  'biological_context',
  'scope_boundary',
  'alternative_interpretation',
  'falsification',
  'comparison',
]);

const JointEvidenceRefSchema = z.string().regex(/^interface_joint:\d+:\d+$/).max(60) as z.ZodType<`interface_joint:${number}:${number}`>;
export const EvidenceRefSchema = z.union([JointEvidenceRefSchema, z.enum([
  'dataset_coverage',
  'input_conditions',
  'primary_interface_iptm',
  'primary_interface_pae',
  'primary_interface_contacts',
  'primary_interface_consensus',
  'ensemble_metric_comparison',
  'ensemble_structural_analysis',
  'ensemble_contact_persistence',
  'lowest_confidence_region',
  'active_selection_pae',
  'top_structural_region_plddt',
  'top_structural_region_pae',
  'ranking_score',
  'overall_ptm',
  'overall_iptm',
  'clash_status',
  'active_structure_selection',
  'active_selection_plddt',
  'active_structure_measurement',
  'comparison_alignment',
])]);

export const AssistantPlanSchema = z.object({
  intent: AssistantIntentSchema,
  evidenceRefs: z.array(EvidenceRefSchema).max(4)
    .refine((refs) => refs.length === new Set(refs).size, 'Evidence references must be unique'),
  language: z.enum(['en', 'ja']),
  followUpIntents: z.array(AssistantIntentSchema).min(1).max(3)
    .refine((intents) => intents.length === new Set(intents).size, 'Follow-up intents must be unique'),
  backgroundAnswer: z.string().trim().min(1).max(700).nullable(),
}).superRefine((plan, context) => {
  if (plan.intent === 'biological_context' && plan.backgroundAnswer === null) {
    context.addIssue({ code: 'custom', path: ['backgroundAnswer'], message: 'Biological context requires a background answer' });
  }
  if (plan.intent !== 'biological_context' && plan.backgroundAnswer !== null) {
    context.addIssue({ code: 'custom', path: ['backgroundAnswer'], message: 'Only biological context may include a background answer' });
  }
});

export const AssistantDraftSchema = z.object({
  intent: AssistantIntentSchema,
  evidenceRefs: z.array(EvidenceRefSchema).max(4)
    .refine((refs) => refs.length === new Set(refs).size, 'Evidence references must be unique'),
  language: z.enum(['en', 'ja']),
  answer: z.string().trim().min(1).max(1200),
  alternative: z.string().trim().min(1).max(700),
  falsification: z.string().trim().min(1).max(700),
  nextQuestions: z.array(z.string().trim().min(3).max(200)).min(1).max(3)
    .refine((questions) => questions.length === new Set(questions).size, 'Follow-up questions must be unique'),
  caveats: z.array(z.string().trim().min(1).max(320)).min(1).max(4),
});

const AssistantEvidenceSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(100),
  interpretation: z.string().min(1).max(180),
  action: EvidenceActionSchema,
  source: z.string().max(8000).optional(),
});

export const AssistantResponseSchema = z.object({
  kind: z.enum(['confidence_analysis', 'biological_background']),
  answer: z.string().min(1).max(1200),
  evidence: z.array(AssistantEvidenceSchema).max(4)
    .refine((items) => items.length === new Set(items.map((item) => item.id)).size, 'Evidence IDs must be unique'),
  alternative: z.string().min(1).max(700),
  falsification: z.string().min(1).max(700),
  nextQuestions: z.array(z.string().min(3).max(200)).min(1).max(3),
  caveats: z.array(z.string().min(1).max(320)).max(4),
});

// Older saved conversations may omit kind and follow-up questions. All fields
// read by the conversation builder and UI must still have their complete shape.
export const StoredAssistantResponseSchema = AssistantResponseSchema.extend({
  kind: AssistantResponseSchema.shape.kind.optional(),
  nextQuestions: z.array(z.string().min(3).max(200)).max(3),
});

const AgentInterfaceFactSchema = z.object({
  contactEvidence: z.object({
    version: z.literal(1), tokenPairCount:z.number().int().nonnegative(), mappedTokenPairCount:z.number().int().nonnegative(),
    coordinateContactTokenPairCount:z.number().int().nonnegative(), probabilityAssessedCount:z.number().int().nonnegative(),
    meanProbabilityOnCoordinateContacts:z.number().min(0).max(1).nullable(), samplePolicy:z.string().max(240),
    sources:z.object({coordinates:z.string().max(2000),pae:z.string().max(2000).nullable(),contactProbability:z.string().max(2000).nullable(),plddt:z.string().max(2000).nullable()}),
    samples:z.array(z.object({residueA:z.string().max(40),residueB:z.string().max(40),coordinateContact:z.boolean().nullable(),
      minimumHeavyAtomDistance:z.number().finite().nonnegative().nullable(), contactProbability:z.number().min(0).max(1).nullable(),reverseContactProbability:z.number().min(0).max(1).nullable(),
      paeBOnA:z.number().finite().nonnegative().nullable(),paeAOnB:z.number().finite().nonnegative().nullable(),
      plddtA:z.number().min(0).max(100).nullable(),plddtB:z.number().min(0).max(100).nullable(),plddtLevel:z.enum(['atom_mean','token_mean'])})).max(8),
  }).superRefine((e,ctx)=>{if(e.mappedTokenPairCount>e.tokenPairCount||e.coordinateContactTokenPairCount>e.mappedTokenPairCount||e.probabilityAssessedCount>e.tokenPairCount)ctx.addIssue({code:'custom',message:'Inconsistent joint evidence coverage.'});}).optional(),
  chainA: z.string().min(1).max(12),
  chainB: z.string().min(1).max(12),
  iptm: z.number().nullable(),
  paeMin: z.number().nullable(),
  paeMedian: z.number().nullable(),
  paeMean: z.number().nullable(),
  paeForwardMean: z.number().nullable(),
  paeReverseMean: z.number().nullable(),
  lowPaeFraction: z.number().nullable(),
  contactCount: z.number().int().nonnegative().nullable(),
  contactingResidueCountA: z.number().int().nonnegative().nullable(),
  contactingResidueCountB: z.number().int().nonnegative().nullable(),
  contactResidueRanges: z.array(ResidueRangeSchema).max(32),
});

const AgentDomainFactSchema = z.object({
  id: z.string().max(80),
  label: z.string().max(120),
  chainId: z.string().max(12),
  start: z.number().int(),
  end: z.number().int(),
  source: z.enum(['interpro', 'provided', 'pae']),
  meanPlddt: z.number().nullable(),
  meanInternalPae: z.number().nullable(),
  closestDomainId: z.string().nullable(),
  closestDomainLabel: z.string().nullable(),
  closestDomainPae: z.number().nullable(),
});

const AgentSelectionFactSchema = z.object({
  source: z.string().max(2000).optional(),
  label: z.string().max(200),
  meanPae: z.number().nullable(),
  medianPae: z.number().nullable(),
  forwardMeanPae: z.number().nullable(),
  reverseMeanPae: z.number().nullable(),
  lowPaeFraction: z.number().nullable(),
  alignedLabel: z.string().max(160),
  scoredLabel: z.string().max(160),
  residueRanges: z.array(ResidueRangeSchema).max(16),
  matrixRange: z.object({
    xIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
    yIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
    xStart: z.number().int().nonnegative(),
    xEnd: z.number().int().nonnegative(),
    yStart: z.number().int().nonnegative(),
    yEnd: z.number().int().nonnegative(),
  }),
});

export const AssistantSelectionContextSchema = z.object({
  selection: AgentSelectionFactSchema.nullable(),
  structureSelection: StructureSelectionFactSchema.nullable().optional(),
});

const EnsembleContactSchema = z.object({
  chainA: z.string().min(1).max(12), residueA: z.string().min(1).max(32),
  chainB: z.string().min(1).max(12), residueB: z.string().min(1).max(32),
  observedCount: z.number().int().min(1).max(MAX_IMPORTED_FILES), assessableModelCount: z.number().int().min(1).max(MAX_IMPORTED_FILES), fraction: z.number().finite().min(0).max(1),
}).strict().refine(c => c.observedCount <= c.assessableModelCount && Math.abs(c.fraction - c.observedCount/c.assessableModelCount) < 1e-10, 'Inconsistent contact persistence denominator.');
const EnsembleFactsSchema = z.object({
  referencePredictionId: z.string().min(1).max(120),
  alignmentAnchor: z.object({ kind: z.enum(['global','chain','selection']), chainId: z.string().max(12).optional(), residueCount: z.number().int().min(0).max(100000).optional() }).strict(),
  predictionCount: z.number().int().min(1).max(MAX_IMPORTED_FILES), assessablePredictionCount: z.number().int().min(0).max(MAX_IMPORTED_FILES), distinctCoordinatePredictionCount: z.number().int().min(0).max(MAX_IMPORTED_FILES),
  medianAnchorRmsd: z.number().finite().nonnegative().nullable(), medianGlobalRmsd: z.number().finite().nonnegative().nullable(), medianInterfaceRmsd: z.number().finite().nonnegative().nullable(), medianContactJaccard: z.number().finite().min(0).max(1).nullable(),
  highVariabilityRegions: z.array(ResidueRangeSchema.extend({ meanVariability: z.number().finite().nonnegative(), minModelCount:z.number().int().min(2).max(MAX_IMPORTED_FILES) }).strict()).max(8),
  strongestContactPersistence: z.array(EnsembleContactSchema).max(8), lowestRecurrentContactPersistence: z.array(EnsembleContactSchema).max(8),
  contactDefinition: z.literal('Polymer ATOM heavy-atom contact ≤ 5 Å; primary alternate conformer'),
  interpretation: z.literal('Prediction agreement is not molecular dynamics or experimental validation; duplicate coordinates do not establish independent evidence.'),
}).strict().refine(e => e.assessablePredictionCount <= e.predictionCount && e.distinctCoordinatePredictionCount <= e.predictionCount
  && [...e.strongestContactPersistence,...e.lowestRecurrentContactPersistence].every(c => c.assessableModelCount <= e.predictionCount)
  && e.lowestRecurrentContactPersistence.every(c => c.observedCount >= 2), 'Inconsistent ensemble coverage.');

export const AgentAnalysisDatasetSchema = z.object({
  inputConditions: InputConditionsSchema.optional(),
  fileCoverage: z.object({total:z.number().int().min(0).max(MAX_IMPORTED_FILES),used:z.number().int().nonnegative(),retained:z.number().int().nonnegative(),unavailable:z.number().int().nonnegative(),
    kinds:z.array(z.object({kind:z.string().max(40),count:z.number().int().nonnegative()})).max(12)}).refine(files=>files.used+files.retained+files.unavailable===files.total&&files.kinds.reduce((sum,item)=>sum+item.count,0)===files.total,'Inconsistent file coverage.').optional(),
  ensemble: EnsembleFactsSchema.optional(),
  coverage: z.object({
    totalPredictionCount: z.number().int().min(1).max(MAX_IMPORTED_FILES),
    omittedPredictionIds: z.array(z.string().max(120)).max(MAX_IMPORTED_FILES),
    totalInterfaceCount: z.number().int().nonnegative().max(32640),
    evaluatedInterfaceCount: z.number().int().nonnegative().max(12),
    selectionPolicy: z.string().max(120),
    coordinateIdentity: z.string().max(120),
    contactScope: z.string().max(120),
  }).optional(),
  jobName: z.string().max(200),
  activePredictionId: z.string().min(1).max(120),
  predictionCount: z.number().int().min(1).max(MAX_IMPORTED_FILES),
  independentCoordinateSetCount: z.number().int().min(0).max(MAX_IMPORTED_FILES),
  predictions: z.array(z.object({
    summaryDetails:z.object({source:z.string().max(2000).nullable(),fractionDisordered:z.number().min(0).max(1).nullable(),omittedChainCount:z.number().int().nonnegative(),chains:z.array(z.object({chainId:z.string().max(12),ptm:z.number().min(0).max(1).nullable(),iptm:z.number().min(0).max(1).nullable()})).max(64)}).optional(),
    predictionId: z.string().min(1).max(120),
    label: z.string().min(1).max(100),
    seed: z.string().max(100).nullable(),
    sample: z.number().int().nullable(),
    rankingScore: z.number().nullable(),
    ptm: z.number().nullable(),
    iptm: z.number().nullable(),
    hasClash: z.boolean().nullable(),
    hasPae: z.boolean(),
    hasPlddt: z.boolean(),
    lowConfidenceRegions: z.array(ResidueRangeSchema.extend({ meanPlddt: z.number() })).max(8),
    domains: z.array(AgentDomainFactSchema).max(256),
    selection: AgentSelectionFactSchema.nullable(),
    interfaces: z.array(AgentInterfaceFactSchema).max(12),
  })).min(1).max(MAX_IMPORTED_FILES),
  consensusInterfaces: z.array(z.object({
    chainA: z.string().min(1).max(12),
    chainB: z.string().min(1).max(12),
    predictionCount: z.number().int().min(1).max(MAX_IMPORTED_FILES),
    confidenceEvaluatedCount: z.number().int().min(0).max(MAX_IMPORTED_FILES),
    confidenceSupportedCount: z.number().int().min(0).max(MAX_IMPORTED_FILES),
    contactComparableCount: z.number().int().min(0).max(MAX_IMPORTED_FILES),
    similarContactCount: z.number().int().min(0).max(MAX_IMPORTED_FILES).nullable(),
    medianContactJaccard: z.number().min(0).max(1).nullable(),
    medianIptm: z.number().nullable(),
    medianPae: z.number().nullable(),
    reproducibilityAssessable: z.boolean(),
    activeContactRanges: z.array(ResidueRangeSchema).max(32),
  })).max(12),
}).superRefine((data, context) => {
  const ids = data.predictions.map(item => item.predictionId);
  if (data.ensemble && (data.ensemble.referencePredictionId !== data.activePredictionId || data.ensemble.predictionCount !== (data.coverage?.totalPredictionCount ?? data.predictionCount))) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Ensemble facts refer to another reference or dataset.' });
  }
  if (data.predictionCount !== ids.length || new Set(ids).size !== ids.length || !ids.includes(data.activePredictionId) || data.independentCoordinateSetCount > ids.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Dataset model identity or count is inconsistent.' });
  }
  if (data.coverage && (data.coverage.totalPredictionCount !== ids.length + data.coverage.omittedPredictionIds.length || data.coverage.omittedPredictionIds.some(id => ids.includes(id)))) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Dataset coverage is inconsistent.' });
  }
});

export const AssistantRequestSchema = z.object({
  schemaVersion: z.literal(4).optional().default(4),
  requestId: z.string().uuid().optional(),
  mode: z.enum(['quick', 'deep']).optional().default('quick'),
  turnstileToken: z.string().max(2048).optional(),
  client: z.object({
    platform: z.enum(['web', 'macos']),
    version: z.string().min(1).max(40),
  }).optional().default({ platform: 'web', version: 'web' }),
  question: z.string().trim().min(3).max(400),
  responseLocale: z.enum(['en', 'ja']).optional().default('en'),
  agentProfile: z.enum(['foldlens_researcher', 'interface_investigator']).default('foldlens_researcher'),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().min(1).max(4000),
  })).max(8).default([]),
  discussionContext: z.object({
    version: z.literal(1),
    totalTurns: z.number().int().nonnegative().max(100000),
    userStatements: z.array(z.object({
      turnId: z.number().int().nonnegative(),
      kind: z.enum(['goal', 'hypothesis', 'correction']),
      text: z.string().min(1).max(400),
      predictionId: z.string().max(120),
      selection: z.string().max(200).nullable(),
      ensembleKey: z.string().max(240).nullable(),
    })).max(8),
    earlierExchanges: z.array(z.object({
      turnId: z.number().int().nonnegative(),
      question: z.string().min(1).max(400),
      conclusion: z.string().min(1).max(1200),
      alternative: z.string().max(500),
      proposedCheck: z.string().max(500),
      predictionId: z.string().max(120),
      selection: z.string().max(200).nullable(),
      ensembleKey: z.string().max(240).nullable(),
      source: z.enum(['live', 'local']),
    })).max(3),
  }).optional(),
  viewContext: z.object({
    focusMode: z.enum(['all', 'interface', 'pocket', 'domains']),
    comparisonLabel: z.string().max(100).nullable(),
  }).default({ focusMode: 'all', comparisonLabel: null }),
  findingContext: z.object({
    id: z.string().max(160),
    type: z.enum(['analysis_quality', 'interface_reproducibility', 'local_global_disagreement', 'prediction_outlier', 'local_uncertainty', 'confidence_geometry_conflict']),
    status: z.enum(['supported', 'mixed', 'insufficient_data', 'quality_warning']),
    priorityReason: z.string().max(700).optional(),
    claim: z.string().max(700),
    summary: z.string().max(700),
    subject: z.object({
      label: z.string().max(160),
      chainIds: z.array(z.string().max(24)).max(12),
      predictionIds: z.array(z.string().max(160)).max(128),
      residueRanges: z.array(ResidueRangeSchema).max(64),
    }),
    evidence: z.array(z.object({
      id: z.string().max(200),
      role: z.enum(['supporting', 'counter', 'unknown']),
      kind: z.string().max(100),
      label: z.string().max(180),
      value: z.string().max(120),
      detail: z.string().max(700),
      methodId: z.string().max(100),
      chainIds: z.array(z.string().max(24)).max(12),
      residueRanges: z.array(ResidueRangeSchema).max(64),
    })).max(24),
    ruleVersion: z.string().max(80),
    thresholdSetId: z.string().max(80),
  }).optional(),
  facts: z.object({
    structureSelection: StructureSelectionFactSchema.nullable().optional(),
    structureMeasurement: z.object({
      endpointA: z.string().max(1000), endpointB: z.string().max(1000), kind: z.enum(['atomDistance', 'minimumDistance']),
      distance: z.number().finite().nonnegative(), atomsA: z.number().int().nonnegative(), atomsB: z.number().int().nonnegative(),
      contactCount: z.number().int().nonnegative(), cutoff: z.number().finite().positive(), atomMode: z.enum(['heavy', 'all']),
    }).nullable().optional(),
    comparisonAlignment: z.object({ comparisonLabel: z.string().max(200), rmsd: z.number().finite().nonnegative(), matchedAtoms: z.number().int().nonnegative(), chainMappings: z.array(z.string().max(100)).max(128) }).nullable().optional(),
    jobName: z.string().max(200),
    predictionId: z.string().max(120).optional(),
    predictionLabel: z.string().max(100),
    rankingScore: z.number().nullable(),
    ptm: z.number().nullable(),
    iptm: z.number().nullable(),
    hasClash: z.boolean().nullable(),
    hasPae: z.boolean(),
    hasPlddt: z.boolean(),
    chainRanges: z.array(ResidueRangeSchema).max(128),
    primaryInterface: z.object({
      chainA: z.string(),
      chainB: z.string(),
      iptm: z.number().nullable(),
      paeMin: z.number().nullable(),
      paeMedian: z.number().nullable(),
      paeMean: z.number().nullable(),
      paeForwardMean: z.number().nullable(),
      paeReverseMean: z.number().nullable(),
      lowPaeFraction: z.number().nullable(),
    }).nullable(),
    domains: z.array(z.object({
      id: z.string().max(80),
      label: z.string().max(120),
      chainId: z.string().max(12),
      start: z.number().int(),
      end: z.number().int(),
      source: z.enum(['interpro', 'provided', 'pae']),
      meanPlddt: z.number().nullable(),
      meanInternalPae: z.number().nullable(),
      closestDomainId: z.string().nullable(),
      closestDomainLabel: z.string().nullable(),
      closestDomainPae: z.number().nullable(),
    })).max(256),
    lowConfidenceRegions: z.array(ResidueRangeSchema.extend({ meanPlddt: z.number() })).max(8),
    selection: z.object({
      source: z.string().max(2000).optional(),
      label: z.string(),
      meanPae: z.number().nullable(),
      medianPae: z.number().nullable(),
      forwardMeanPae: z.number().nullable(),
      reverseMeanPae: z.number().nullable(),
      lowPaeFraction: z.number().nullable(),
      alignedLabel: z.string(),
      scoredLabel: z.string(),
      residueRanges: z.array(ResidueRangeSchema),
      matrixRange: z.object({
        xIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
        yIndices: z.array(z.number().int().nonnegative()).min(1).max(100000).optional(),
        xStart: z.number().int().nonnegative(),
        xEnd: z.number().int().nonnegative(),
        yStart: z.number().int().nonnegative(),
        yEnd: z.number().int().nonnegative(),
      }),
    }).nullable(),
    biologicalContext: z.object({
      displayName: z.string().min(1).max(160),
      organism: z.string().max(160).optional(),
      summary: z.object({
        en: z.string().min(1).max(700),
        ja: z.string().min(1).max(700),
      }),
      relevance: z.object({
        en: z.string().min(1).max(700),
        ja: z.string().min(1).max(700),
      }).optional(),
      sourceLabel: z.string().min(1).max(160),
    }).nullable(),
    notices: z.array(z.string()).max(8),
  }),
  dataset: AgentAnalysisDatasetSchema.optional(),
}).superRefine((request, context) => {
  const structure = request.facts.structureSelection;
  if (structure?.selection && (structure.targetCount !== structure.selection.targets.length || structure.selection.targets.some(target => target.predictionId !== request.facts.predictionId))) {
    context.addIssue({ code: 'custom', path: ['facts', 'structureSelection'], message: 'Selected targets must belong to the active prediction.' });
  }
  if (!request.dataset) return;
  const active = request.dataset.predictions.find(item => item.predictionId === request.dataset!.activePredictionId);
  if (request.facts.jobName !== request.dataset.jobName || active?.label !== request.facts.predictionLabel || (request.facts.predictionId && request.facts.predictionId !== active?.predictionId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['dataset'], message: 'Facts and comparison data must refer to the same selected model.' });
  }
});

function sameStrings(actual: string[], expected: string[]) {
  return actual.length === new Set(actual).size
    && actual.length === expected.length
    && [...actual].sort().every((value, index) => value === [...expected].sort()[index]);
}

function sameSelection(actual: Selection, expected: Selection) {
  if (!actual || !expected) return actual === expected;
  return actual.xStart === expected.xStart && actual.xEnd === expected.xEnd
    && actual.yStart === expected.yStart && actual.yEnd === expected.yEnd
    && (['x', 'y'] as const).every(axis => {
      const a = actual[`${axis}Indices`], b = expected[`${axis}Indices`];
      if (!a && !b) return true;
      if (a && b) return a.length === b.length && a.every((token, i) => token === b[i]);
      const exact = a ?? b!;
      return exact.length === expected[`${axis}End`] - expected[`${axis}Start`] + 1
        && exact.every((token, i) => token === expected[`${axis}Start`] + i);
    });
}

function rangeWithin(range: ResidueRange, allowed: ResidueRange[]) {
  return Number.isSafeInteger(range.start) && Number.isSafeInteger(range.end) && range.start <= range.end
    && allowed.some((candidate) => candidate.chainId === range.chainId && range.start >= candidate.start && range.end <= candidate.end);
}

function sameRanges(actual: ResidueRange[], expected: ResidueRange[]) {
  const key = (range: ResidueRange) => `${range.chainId}:${range.start}:${range.end}`;
  return actual.length === expected.length
    && actual.map(key).sort().every((value, index) => value === expected.map(key).sort()[index]);
}

export function isGroundedEvidenceAction(action: EvidenceAction, facts: AnalysisFacts) {
  if (action.type === 'show_structure_selection') {
    const expected = facts.structureSelection?.selection;
    return Boolean(expected && action.structureSelection)
      && action.chainIds.length === 0 && action.residueRanges.length === 0
      && action.selection === null
      && sameStrings(action.structureSelection!.targets.map(selectionTargetKey), expected!.targets.map(selectionTargetKey))
      && action.structureSelection!.targets.every(target => target.predictionId === facts.predictionId);
  }
  if (action.structureSelection) return false;
  if (action.type === 'none') return action.chainIds.length === 0 && action.residueRanges.length === 0 && action.selection === null;
  if (!action.residueRanges.every((range) => rangeWithin(range, facts.chainRanges))) return false;
  const actionRangeChains = [...new Set(action.residueRanges.map((range) => range.chainId))];
  if (action.type === 'show_interface') {
    const primary = facts.primaryInterface;
    return Boolean(primary) && action.selection === null
      && sameStrings(action.chainIds, [primary!.chainA, primary!.chainB])
      && action.residueRanges.length > 0
      && actionRangeChains.every((chainId) => action.chainIds.includes(chainId));
  }
  if (action.type === 'show_residues') {
    return action.selection === null && action.residueRanges.length > 0 && sameStrings(action.chainIds, actionRangeChains);
  }
  const selection = facts.selection;
  return Boolean(selection) && sameSelection(action.selection, selection!.matrixRange)
    && sameRanges(action.residueRanges, selection!.residueRanges)
    && sameStrings(action.chainIds, [...new Set(selection!.residueRanges.map((range) => range.chainId))]);
}

export function isGroundedAssistantResponse(response: AssistantResponse, facts: AnalysisFacts, dataset?: AgentAnalysisDataset) {
  if (dataset?.ensemble && /\b(?:is|are|shows?|demonstrates?|indicates?)\s+(?:(?:highly|intrinsically|a)\s+)?(?:flexible|flexibility|a?\s*validated interaction|a?\s*stable interaction|real binding|molecular dynamics)\b|\binteraction is real\b/i.test(response.answer)) return false;
  const catalog = buildEvidenceCatalog(facts, dataset);
  if (response.evidence.length !== new Set(response.evidence.map((item) => item.id)).size) return false;
  return response.evidence.every((item) => {
    const expected = catalog.get(item.id);
    return Boolean(expected)
      && item.label === expected!.label
      && item.value === expected!.value
      && item.interpretation === expected!.interpretation
      && item.source === expected!.source
      && item.action.type === expected!.action.type
      && sameStrings(item.action.chainIds, expected!.action.chainIds)
      && sameRanges(item.action.residueRanges, expected!.action.residueRanges)
      && sameSelection(item.action.selection, expected!.action.selection)
      && isGroundedEvidenceAction(item.action, facts);
  });
}

export function normalizeAssistantResponse(raw: unknown, fallback: AssistantResponse, facts: AnalysisFacts, dataset?: AgentAnalysisDataset): AssistantResponse {
  const parsed = AssistantResponseSchema.safeParse(raw);
  if (parsed.success && isGroundedAssistantResponse(parsed.data, facts, dataset)) return parsed.data;
  if (typeof raw !== 'object' || raw === null) return fallback;

  const legacy = raw as Partial<Record<keyof AssistantResponse, unknown>>;
  const evidence = z.array(AssistantEvidenceSchema).max(4).safeParse(legacy.evidence);
  const nextQuestions = z.array(z.string().min(3).max(200)).min(1).max(3).safeParse(legacy.nextQuestions);
  const caveats = z.array(z.string().min(1).max(320)).max(4).safeParse(legacy.caveats);
  const candidate: AssistantResponse = {
    kind: legacy.kind === 'biological_background' ? 'biological_background' : fallback.kind,
    answer: typeof legacy.answer === 'string' && legacy.answer.trim() ? legacy.answer.slice(0, 1200) : fallback.answer,
    evidence: evidence.success ? evidence.data : fallback.evidence,
    alternative: typeof legacy.alternative === 'string' && legacy.alternative.trim() ? legacy.alternative.slice(0, 700) : fallback.alternative,
    falsification: typeof legacy.falsification === 'string' && legacy.falsification.trim() ? legacy.falsification.slice(0, 700) : fallback.falsification,
    nextQuestions: nextQuestions.success ? nextQuestions.data : fallback.nextQuestions,
    caveats: caveats.success ? caveats.data : fallback.caveats,
  };
  if (!isGroundedAssistantResponse(candidate, facts, dataset)) candidate.evidence = fallback.evidence;
  return AssistantResponseSchema.safeParse(candidate).success ? candidate : fallback;
}
