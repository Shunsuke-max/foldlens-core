import { inspectContactDetails } from './contactDetails';
import { MAX_IMPORTED_FILES } from './af3Artifacts';
import type { AF3Result, FoldLensViewState, SavedView, ViewEvidence, CameraView } from '../types/af3';
import type { EnsembleAnalysis } from './ensembleAnalysis';
export const ENSEMBLE_METHOD_VERSION = 'foldlens-ensemble-v1';

export function validCameraView(value: unknown): value is CameraView {
  return Array.isArray(value) && value.length === 8 && value.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e7)
    && Math.abs(Math.hypot(...value.slice(4)) - 1) < 0.01;
}

export function captureViewEvidence(ensemble: EnsembleAnalysis, selectedKeys: string[], label: string, result?: AF3Result): ViewEvidence {
  const keys = new Set(selectedKeys);
  return {
    label, residueKeys: [...keys], methodVersion: ENSEMBLE_METHOD_VERSION, contactDefinition: ensemble.facts.contactDefinition,
    analyzedPredictionIds: ensemble.comparison.models.map(m => m.predictionId),
    contacts: ensemble.contacts.filter(c => keys.size === 2
      ? keys.has(`${c.chainA}:${c.residueA}`) && keys.has(`${c.chainB}:${c.residueB}`)
      : keys.has(`${c.chainA}:${c.residueA}`) || keys.has(`${c.chainB}:${c.residueB}`)).map(c => result ? inspectContactDetails(result, ensemble, c) : c),
    residues: ensemble.variability.filter(r => keys.has(r.key)),
  };
}

export function createSavedView(name: string, note: string, view: FoldLensViewState, evidence: ViewEvidence): SavedView {
  const { savedViews, researchReviews, proteinNames, ...state } = view;
  void savedViews; void researchReviews; void proteinNames;
  return structuredClone({ id: crypto.randomUUID(), name: name.trim(), note, createdAt: new Date().toISOString(), view: state, evidence });
}

/** Validate derived snapshots before importing them into the workspace/report. */
export function validViewEvidence(value: unknown, knownIds: Set<string>): value is ViewEvidence {
  if (!value || typeof value !== 'object') return false;
  const v = value as ViewEvidence;
  const strings = (items: unknown, limit: number): items is string[] => Array.isArray(items) && items.length <= limit && items.every(s => typeof s === 'string' && s.length <= 1000);
  const finiteOrNull = (n: unknown) => n === null || typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (typeof v.label !== 'string' || v.label.length > 100000 || typeof v.methodVersion !== 'string' || v.methodVersion.length > 120
    || typeof v.contactDefinition !== 'string' || v.contactDefinition.length > 1000 || !strings(v.residueKeys, 100000)
    || !strings(v.analyzedPredictionIds, MAX_IMPORTED_FILES) || new Set(v.analyzedPredictionIds).size !== v.analyzedPredictionIds.length || !v.analyzedPredictionIds.every(id => knownIds.has(id))) return false;
  if (!Array.isArray(v.contacts) || v.contacts.length > 100000 || !v.contacts.every(c => c && typeof c === 'object'
    && [c.chainA, c.chainB, c.residueA, c.residueB].every(s => typeof s === 'string' && s.length <= 128)
    && Number.isSafeInteger(c.observedCount) && Number.isSafeInteger(c.assessableModelCount) && c.observedCount >= 0 && c.observedCount <= c.assessableModelCount && c.assessableModelCount <= v.analyzedPredictionIds.length
    && typeof c.fraction === 'number' && Number.isFinite(c.fraction) && c.fraction >= 0 && c.fraction <= 1
    && Array.isArray(c.models) && c.models.length <= MAX_IMPORTED_FILES && c.models.every(m => m && knownIds.has(m.predictionId) && ['present', 'absent', 'unassessable'].includes(m.state) && typeof m.reason === 'string' && m.reason.length <= 10000 && (m.detail === undefined || validContactDetail(m.detail))))) return false;
  return Array.isArray(v.residues) && v.residues.length <= 100000 && v.residues.every(r => r && typeof r === 'object'
    && [r.key, r.chainId, r.residueId].every(s => typeof s === 'string' && s.length <= 1000)
    && Number.isSafeInteger(r.residueNumber) && finiteOrNull(r.variability) && Number.isSafeInteger(r.modelCount) && r.modelCount >= 0 && r.modelCount <= v.analyzedPredictionIds.length);
}

function validContactDetail(value: unknown) {
  if (!value || typeof value !== 'object') return false;
  const d = value as import('../types/ensemble').ContactModelObservation['detail'];
  const metric = (n: unknown, max = Infinity) => n === null || typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max;
  return Boolean(d && metric(d.distance) && metric(d.paeBOnA) && metric(d.paeAOnB) && metric(d.plddtA, 100) && metric(d.plddtB, 100)
    && (d.mappedResidues === null || Array.isArray(d.mappedResidues) && d.mappedResidues.length === 2 && d.mappedResidues.every(s => typeof s === 'string' && s.length <= 1000))
    && typeof d.confidenceReason === 'string' && d.confidenceReason.length <= 10000);
}
