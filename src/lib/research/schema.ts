import { z } from 'zod';
const text = z.string().max(4000);
const id = z.string().min(1).max(160);
export const RefSchema = z.object({ id, revision: z.number().int().positive() }).strict();
export type Ref = z.infer<typeof RefSchema>;
export const TargetSchema = z.object({
  species: text.nullable(), accession: text.nullable(), isoform: text.nullable(), range: text.nullable(),
  modifications: text.nullable(), mapping: z.enum(['unknown', 'exact_local', 'manual']), mappingNote: text.nullable(),
}).strict();
export const unknownTarget: z.infer<typeof TargetSchema> = { species: null, accession: null, isoform: null, range: null, modifications: null, mapping: 'unknown', mappingNote: null };
const base = { id, revision: z.number().int().positive(), questionId: id, createdAt: z.string().datetime(), author: text, reason: text, deleted: z.boolean(), basedOn: z.array(RefSchema).max(100) };
export const QuestionSchema = z.object({ ...base, title: text.min(1), body: text.min(1), private: z.boolean(), target: TargetSchema, analysisIds: z.array(id) }).strict();
export const SourceSchema = z.object({ ...base,
  kind: z.enum(['analysis', 'literature', 'annotation', 'record']), title: text.min(1), identifiers: z.array(z.string().max(300)).max(30),
  target: TargetSchema.optional(), retrievalNote: text.optional(),
  provider: z.enum(['local', 'manual', 'uniprot', 'europepmc']), retrievedAt: z.string().datetime().nullable(),
  coverage: z.enum(['metadata', 'abstract', 'section', 'annotation', 'local']),
  text: z.string().max(30000), textOmitted: z.boolean(), locator: text.nullable(), license: text.nullable(),
  parentIds: z.array(id).max(100), evidenceCodes: z.array(text).max(100), synthetic: z.boolean(),
}).strict();
export const StructureRefSchema = z.object({
  analysisId: id, resultId: id, fingerprint: id, predictionId: id, findingId: id,
  chainIds: z.array(z.string().max(24)).max(100),
  ranges: z.array(z.object({ chainId: z.string().max(24), start: z.number().int(), end: z.number().int() }).strict()).max(200),
  view: z.enum(['model', 'residues', 'interface', 'pae']), mapping: z.enum(['exact_local', 'unknown']), methodVersion: text,
}).strict();
export type StructureRef = z.infer<typeof StructureRefSchema>;
export const EvidenceSchema = z.object({ ...base,
  source: RefSchema, origin: z.enum(['calculated', 'reported', 'annotation', 'observed', 'ai_interpretation']),
  claim: text.min(1), numeric: z.object({ value: z.number().finite(), unit: z.string().max(100) }).strict().nullable(),
  method: text.nullable(), conditions: text.nullable(), target: TargetSchema,
  excerpt: z.object({ text: z.string().min(1).max(400), start: z.number().int().nonnegative(), section: text }).strict().nullable(),
  limitations: text, review: z.enum(['extracted', 'reviewed']), synthetic: z.boolean(), structure: StructureRefSchema.nullable(),
}).strict();
export const LinkSchema = z.object({ evidence: RefSchema, role: z.enum(['supports', 'challenges', 'contextualizes', 'not_assessable']), reason: text.min(1), conditions: text.nullable(), author: text }).strict();
export const HypothesisSchema = z.object({ ...base,
  statement: text.min(1), scope: text, grounds: text, assumptions: text, alternatives: text, predictions: text, unresolved: text,
  links: z.array(LinkSchema).max(100), state: z.enum(['draft', 'under_review', 'prioritized', 'archived']),
  origin: z.enum(['human', 'ai']), runId: id.nullable(), proposalIndex: z.number().int().min(0).max(2).optional(),
}).strict();
export const PlanSchema = z.object({ ...base, title: text.min(1), distinguishes: text,
  expectations: z.array(z.object({ hypothesis: RefSchema, prediction: text.min(1) }).strict()).min(1).max(10),
  controls: text, conditions: text, measurements: text, uninterpretable: text,
}).strict();
export const ObservationSchema = z.object({ ...base, plan: RefSchema, evidence: RefSchema, interpretation: text }).strict();
// The AI output contains interpretations and proposals, never measurement objects or viewer commands.
const CitationSchema = z.object({ evidence: RefSchema, coverage: SourceSchema.shape.coverage }).strict();
export const ProposalSchema = z.object({
  summary: z.object({ text, citations: z.array(CitationSchema).max(20) }).strict(),
  insufficientReason: text.nullable(),
  hypotheses: z.array(z.object({ statement: text, scope: text, grounds: text, assumptions: text, alternatives: text, predictions: text, unresolved: text,
    links: z.array(z.object({ evidence: RefSchema, role: LinkSchema.shape.role, reason: text, conditions: text.nullable(), coverage: SourceSchema.shape.coverage }).strict()).max(20),
  }).strict()).max(3),
}).strict();
export type Proposal = z.infer<typeof ProposalSchema>;
export const SnapshotSchema = z.object({
  projectId: id, question: QuestionSchema, evidence: z.array(EvidenceSchema).max(20), sources: z.array(SourceSchema.omit({ text: true })).max(20),
}).strict();
export type ResearchSnapshot = z.infer<typeof SnapshotSchema>;
export const RunSchema = z.object({ ...base, snapshot: SnapshotSchema, promptVersion: z.literal('research-v1'), schemaVersion: z.literal(1), model: text.nullable(),
  status: z.enum(['pending', 'complete', 'failed', 'unavailable']), proposal: ProposalSchema.nullable(), error: text.nullable(),
  durationMs: z.number().nonnegative().nullable(), requestId: id,
}).strict();
export const ProjectSchema = z.object({ format: z.literal('foldlens-research'), schemaVersion: z.literal(1), id, version: z.number().int().nonnegative(), title: text.min(1), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  questions: z.array(QuestionSchema).max(1000), sources: z.array(SourceSchema).max(5000), evidence: z.array(EvidenceSchema).max(10000), hypotheses: z.array(HypothesisSchema).max(5000), plans: z.array(PlanSchema).max(5000), observations: z.array(ObservationSchema).max(5000), runs: z.array(RunSchema).max(1000),
  projectHistory: z.array(z.object({ title: text, at: z.string().datetime() }).strict()),
}).strict();
export type Project = z.infer<typeof ProjectSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type Hypothesis = z.infer<typeof HypothesisSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type ResearchRun = z.infer<typeof RunSchema>;
export type Table = 'questions' | 'sources' | 'evidence' | 'hypotheses' | 'plans' | 'observations' | 'runs';
export const tables: Table[] = ['questions', 'sources', 'evidence', 'hypotheses', 'plans', 'observations', 'runs'];
