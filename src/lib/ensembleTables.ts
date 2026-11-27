import type { AF3Result } from '../types/af3';
import { inspectContactDetails, nearContactCutoff } from './contactDetails';
import type { EnsembleAnalysis } from './ensembleAnalysis';
import { ENSEMBLE_METHOD_VERSION } from './savedViews';

function cell(value: unknown) {
  if (value === undefined || value === null) return '';
  const text = String(value).replace(/[\t\r\n]+/g, ' ');
  return typeof value === 'string' && /^[=+@-]/.test(text) ? `'${text}` : text;
}

/** Complete descriptive tables in the reference residue namespace. No display filter. */
export function buildEnsembleTsv(kind: 'contacts' | 'residues', analysis: EnsembleAnalysis, result?: AF3Result) {
  const commonHeaders = ['method_version', 'reference_id', 'alignment_anchor', 'interface', 'contact_definition'];
  const common = [ENSEMBLE_METHOD_VERSION, analysis.comparison.referencePredictionId, JSON.stringify(analysis.anchor), analysis.interfaceChains?.join('–'), analysis.facts.contactDefinition];
  const rows: unknown[][] = kind === 'contacts' ? [
    [...commonHeaders, 'chain_a', 'residue_a', 'chain_b', 'residue_b', 'observed_count', 'assessable_count', 'model_id', 'state', 'reason', 'distance_angstrom', 'near_cutoff_4_5_to_5_5', 'mapped_residue_1', 'mapped_residue_2', 'pae_2_on_1_angstrom', 'pae_1_on_2_angstrom', 'plddt_1', 'plddt_2', 'confidence_reason'],
    ...analysis.contacts.flatMap(c => (result ? inspectContactDetails(result, analysis, c) : c).models.map(m => [...common, c.chainA, c.residueA, c.chainB, c.residueB, c.observedCount, c.assessableModelCount, m.predictionId, m.state, m.reason, m.detail?.distance, m.detail?.distance == null ? null : nearContactCutoff(m.detail.distance), ...(m.detail?.mappedResidues ?? [null, null]), m.detail?.paeBOnA, m.detail?.paeAOnB, m.detail?.plddtA, m.detail?.plddtB, m.detail?.confidenceReason])),
  ] : (() => {
    const coordinates = new Map(analysis.comparison.models.map(m => [m.predictionId, new Map(m.alignedCoordinates?.map(p => [p.key, p]))]));
    return [
      [...commonHeaders, 'residue', 'variability_angstrom', 'model_count', 'model_id', 'state', 'aligned_x', 'aligned_y', 'aligned_z', 'reason'],
      ...analysis.variability.flatMap(r => analysis.comparison.models.map(m => {
        const p = coordinates.get(m.predictionId)?.get(r.key);
        return [...common, r.key, r.variability, r.modelCount, m.predictionId, p ? 'available' : 'unassessable', p?.x, p?.y, p?.z, p ? '' : m.transform ? 'Matching representative atom unavailable' : m.reason];
      })),
    ];
  })();
  return rows.map(row => row.map(cell).join('\t')).join('\n') + '\n';
}
