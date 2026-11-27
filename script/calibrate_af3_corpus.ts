import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import { parseEntries } from '../src/lib/af3Parser';
import { buildAutomaticAnalysis } from '../src/lib/automaticAnalysis';
import { evaluateFindingCalibration, summarizeFindingCalibration, type FindingCalibrationObservation } from '../src/lib/findingCalibration';
import { FINDING_THRESHOLD_DEFINITIONS } from '../src/lib/findings';
import { FINDING_ENGINE_VERSION, FINDING_RULE_VERSION, FINDING_THRESHOLD_SET_ID, type FindingStatus, type FindingType } from '../src/types/findings';

type ManifestCase = {
  id: string;
  description: string;
  path: string;
  expectedPrimaryType: FindingType;
  expectedPrimaryStatus?: FindingStatus;
  requiredEvidenceKinds?: string[];
  labelRationale: string;
  tags: string[];
};

type CalibrationManifest = {
  corpusId: string;
  description: string;
  sourceUrl: string;
  sourceCitation: string;
  termsAcknowledged: boolean;
  review: {
    reviewerId: string;
    reviewedAt: string;
    blindedToFoldLensOutput: boolean;
  };
  coveragePolicy?: {
    minimumCaseCount?: number;
    requiredTags?: string[];
  };
  cases: ManifestCase[];
};

const SUPPORTED = new Set(['.cif', '.mmcif', '.json', '.csv']);

function filesBelow(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(root, entry.name);
    if (entry.isSymbolicLink()) return [];
    return entry.isDirectory() ? filesBelow(path) : SUPPORTED.has(extname(entry.name).toLowerCase()) ? [path] : [];
  }).sort();
}

function readCaseEntries(root: string) {
  if (!statSync(root).isDirectory()) throw new Error(`Calibration case path is not a directory: ${root}`);
  return filesBelow(root).map((path) => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }));
}

function inputDigest(entries: Array<{ path: string; text: string }>) {
  const digest = createHash('sha256');
  entries.forEach((entry) => {
    digest.update(entry.path);
    digest.update('\0');
    digest.update(entry.text);
    digest.update('\0');
  });
  return `sha256:${digest.digest('hex')}`;
}

function primaryFinding(run: ReturnType<typeof buildAutomaticAnalysis>['run']) {
  return run.findings.find((item) => item.id === run.primaryFindingId) ?? run.findings[0];
}

const manifestPath = process.argv[2];
if (!manifestPath) throw new Error('Usage: npm run calibrate:findings -- <manifest.json> [report.json]');
const absoluteManifestPath = resolve(manifestPath);
const manifest = JSON.parse(readFileSync(absoluteManifestPath, 'utf8')) as CalibrationManifest;
if (!manifest.termsAcknowledged) throw new Error('Set termsAcknowledged to true only after reviewing the source dataset and AlphaFold 3 output terms.');
if (!manifest.cases?.length) throw new Error('The calibration manifest has no labelled cases.');
if (!manifest.review?.reviewerId || !manifest.review.reviewedAt) throw new Error('The calibration manifest must identify the domain reviewer and review date.');
if (manifest.cases.some((candidate) => !candidate.labelRationale?.trim())) throw new Error('Every calibration case requires a written labelRationale.');
if (manifest.cases.some((candidate) => !candidate.tags?.length)) throw new Error('Every calibration case requires at least one coverage tag.');

const evaluatedAt = new Date().toISOString();
const observations: FindingCalibrationObservation[] = [];
const caseReports = manifest.cases.map((candidate) => {
  const caseRoot = resolve(dirname(absoluteManifestPath), candidate.path);
  const entries = readCaseEntries(caseRoot);
  const result = parseEntries(entries, candidate.id);
  const automatic = buildAutomaticAnalysis(result);
  const [evaluation] = evaluateFindingCalibration([{
    id: candidate.id,
    description: candidate.description,
    input: {
      result,
      dataset: automatic.dataset,
      comparison: automatic.comparison,
      uncertainRegions: automatic.regions,
      generatedAt: evaluatedAt,
    },
    expectedPrimaryType: candidate.expectedPrimaryType,
    expectedPrimaryStatus: candidate.expectedPrimaryStatus,
    requiredEvidenceKinds: candidate.requiredEvidenceKinds,
  }]);
  const primary = primaryFinding(automatic.run);
  const nonReferenceModels = automatic.comparison.models.filter((model) => model.predictionId !== automatic.comparison.referencePredictionId);
  observations.push({
    id: candidate.id,
    medianGlobalRmsd: automatic.comparison.medianGlobalRmsd,
    medianInterfaceRmsd: automatic.comparison.medianInterfaceRmsd,
    medianContactJaccard: automatic.comparison.medianContactJaccard,
    ambiguousChainCorrespondenceCount: nonReferenceModels.filter((model) => model.chainCorrespondence?.ambiguous).length,
    orientationAssessableModelCount: nonReferenceModels.filter((model) => model.anchorRelativeOrientation?.assessable).length,
    orientationModelCount: nonReferenceModels.filter((model) => model.anchorRelativeOrientation !== undefined).length,
  });
  return {
    ...evaluation,
    description: candidate.description,
    labelRationale: candidate.labelRationale,
    tags: [...candidate.tags].sort(),
    sourcePath: candidate.path,
    inputDigest: inputDigest(entries),
    predictionCount: result.predictions.length,
    independentCoordinateSetCount: automatic.comparison.independentCoordinateSetCount,
    referencePredictionId: automatic.comparison.referencePredictionId,
    interfaceChains: automatic.interfaceChains ?? null,
    medianGlobalRmsd: automatic.comparison.medianGlobalRmsd,
    medianInterfaceRmsd: automatic.comparison.medianInterfaceRmsd,
    medianContactJaccard: automatic.comparison.medianContactJaccard,
    primaryClaim: primary.claim,
    findingTypes: automatic.run.findings.map((finding) => finding.type),
    chainCorrespondence: automatic.comparison.models.map((model) => ({
      predictionId: model.predictionId,
      assessable: model.chainCorrespondence?.assessable ?? false,
      ambiguous: model.chainCorrespondence?.ambiguous ?? false,
      candidateCount: model.chainCorrespondence?.candidateCount ?? 0,
      mapping: model.chainCorrespondence?.mapping ?? [],
    })),
    anchorRelativeOrientation: automatic.comparison.models.map((model) => ({
      predictionId: model.predictionId,
      assessable: model.anchorRelativeOrientation?.assessable ?? false,
      rotationAngleDegrees: model.anchorRelativeOrientation?.rotationAngleDegrees ?? null,
      centroidTranslation: model.anchorRelativeOrientation?.centroidTranslation ?? null,
      targetRmsdAfterAnchorAlignment: model.anchorRelativeOrientation?.targetRmsdAfterAnchorAlignment ?? null,
      targetInternalRmsd: model.anchorRelativeOrientation?.targetInternalRmsd ?? null,
      reason: model.anchorRelativeOrientation?.reason ?? 'No interface pair was selected.',
    })),
  };
});

const summary = summarizeFindingCalibration(caseReports, observations);
const availableTags = new Set(manifest.cases.flatMap((candidate) => candidate.tags));
const coverageGaps = [
  ...(manifest.coveragePolicy?.minimumCaseCount && manifest.cases.length < manifest.coveragePolicy.minimumCaseCount
    ? [`Corpus has ${manifest.cases.length} cases; policy requires at least ${manifest.coveragePolicy.minimumCaseCount}.`]
    : []),
  ...(manifest.coveragePolicy?.requiredTags ?? []).filter((tag) => !availableTags.has(tag)).map((tag) => `Missing required coverage tag: ${tag}.`),
];
const report = {
  schemaVersion: 1,
  corpusId: manifest.corpusId,
  description: manifest.description,
  sourceUrl: manifest.sourceUrl,
  sourceCitation: manifest.sourceCitation,
  evaluatedAt,
  review: manifest.review,
  engine: {
    engineVersion: FINDING_ENGINE_VERSION,
    ruleVersion: FINDING_RULE_VERSION,
    thresholdSetId: FINDING_THRESHOLD_SET_ID,
    thresholds: FINDING_THRESHOLD_DEFINITIONS,
  },
  coverage: { policy: manifest.coveragePolicy ?? null, availableTags: [...availableTags].sort(), gaps: coverageGaps },
  summary,
  cases: caseReports,
};
const outputPath = resolve(process.argv[3] ?? `${manifest.corpusId}-finding-calibration.json`);
writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`Finding calibration: ${summary.passedCount}/${caseReports.length} labelled cases passed; ${coverageGaps.length} coverage gaps.\nReport: ${outputPath}\n`);
if (summary.failedCount || coverageGaps.length) process.exitCode = 1;
