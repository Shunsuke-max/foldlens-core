import { describe, expect, it } from 'vitest';
import { buildAgentAnalysisDataset } from '../src/lib/agentDataset';
import { buildAnalysisFacts } from '../src/lib/analysis';
import { demoResult } from '../src/lib/demo';
import { buildAnalysisTools } from './analysisTools';

describe('bounded analysis tools', () => {
  const prediction = demoResult.predictions[0];
  const facts = buildAnalysisFacts(demoResult, prediction, null);
  const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);

  it('exposes coordinate evidence and suppresses missing score references for a reversed active pair', () => {
    const currentFacts = { ...facts, primaryInterface: { ...facts.primaryInterface!, chainA: 'B', chainB: 'A', iptm: null } };
    const currentDataset = structuredClone(dataset);
    currentDataset.predictions[0].interfaces[0].iptm = null;
    currentDataset.predictions[0].interfaces[0].contactCount = 7;
    const { execute } = buildAnalysisTools(currentDataset, currentFacts);
    const observation = JSON.parse(execute('inspect_interface', JSON.stringify({ predictionId: prediction.id, chainA: 'B', chainB: 'A' })).output);
    expect(observation.availableEvidenceRefs).toEqual(['primary_interface_pae', 'primary_interface_contacts', 'interface_joint:0:0']);
    expect(observation.data.contactCount).toBe(7);
  });

  it('exposes strict, read-only tool schemas', () => {
    const { tools } = buildAnalysisTools(dataset, facts);
    expect(tools.map((tool) => tool.name)).toEqual([
      'inspect_input_conditions',
      'inspect_data_coverage',
      'inspect_contact_evidence',
      'inspect_overall_confidence',
      'inspect_interface',
      'find_uncertain_regions',
      'inspect_selected_region',
      'compare_predictions',
      'compare_interface_consistency',
    ]);
    expect(tools.every((tool) => tool.strict === true)).toBe(true);
  });

  it('returns deterministic observations and evidence references', () => {
    const { execute } = buildAnalysisTools(dataset, facts);
    const overall = JSON.parse(execute('inspect_overall_confidence', JSON.stringify({ predictionId: prediction.id })).output);
    const comparison = JSON.parse(execute('compare_predictions', JSON.stringify({
      predictionIds: [], metrics: ['iptm', 'ptm'],
    })).output);

    expect(overall).toMatchObject({
      ok: true,
      tool: 'inspect_overall_confidence',
      data: { predictionId: prediction.id, iptm: prediction.summary.iptm },
    });
    expect(overall.availableEvidenceRefs).toContain('overall_iptm');
    expect(comparison).toMatchObject({ ok: true, tool: 'compare_predictions' });
    expect(comparison.data.predictions).toHaveLength(demoResult.predictions.length);
    expect(comparison.availableEvidenceRefs).toEqual(['ensemble_metric_comparison']);
  });

  it('reports unavailable data as an observation instead of inventing it', () => {
    const { execute } = buildAnalysisTools(dataset, facts);
    const missing = JSON.parse(execute('inspect_overall_confidence', JSON.stringify({ predictionId: 'missing' })).output);
    const consensus = JSON.parse(execute('compare_interface_consistency', JSON.stringify({ chainA: 'A', chainB: 'B' })).output);

    expect(missing).toMatchObject({ ok: false, data: null, availableEvidenceRefs: [] });
    expect(consensus.ok).toBe(true);
    expect(consensus.data.reproducibilityAssessable).toBe(false);
    expect(consensus.summary).toContain('cannot be assessed');
  });

  it('handles unknown tool names and malformed JSON arguments safely without leaking evidence refs', () => {
    const { execute } = buildAnalysisTools(dataset, facts);
    const unknown = JSON.parse(execute('delete_everything', JSON.stringify({})).output);
    const badJson = JSON.parse(execute('inspect_interface', '{not valid json').output);
    const wrongSchema = JSON.parse(execute('inspect_interface', JSON.stringify({ predictionId: prediction.id })).output);

    expect(unknown).toMatchObject({ ok: false, data: null, availableEvidenceRefs: [] });
    expect(unknown.summary).toContain('Unknown analysis tool');
    expect(badJson).toMatchObject({ ok: false, data: null, availableEvidenceRefs: [] });
    expect(badJson.summary).toContain('Invalid arguments');
    expect(wrongSchema).toMatchObject({ ok: false, data: null, availableEvidenceRefs: [] });
    expect(wrongSchema.summary).toContain('Invalid arguments');
  });

  it('unlocks primary_interface_consensus only when consensus reproducibility is assessable', () => {
    const blockedTools = buildAnalysisTools(dataset, facts);
    const blockedObs = JSON.parse(blockedTools.execute('compare_interface_consistency', JSON.stringify({ chainA: 'A', chainB: 'B' })).output);
    expect(blockedObs.availableEvidenceRefs).toEqual([]);

    const distinctDataset = structuredClone(dataset);
    distinctDataset.independentCoordinateSetCount = 2;
    distinctDataset.consensusInterfaces[0] = {
      ...distinctDataset.consensusInterfaces[0],
      reproducibilityAssessable: true,
      similarContactCount: 2,
      contactComparableCount: 2,
      medianContactJaccard: 0.85,
    };
    const unlockedTools = buildAnalysisTools(distinctDataset, facts);
    const unlockedObs = JSON.parse(unlockedTools.execute('compare_interface_consistency', JSON.stringify({ chainA: 'B', chainB: 'A' })).output);
    expect(unlockedObs.ok).toBe(true);
    expect(unlockedObs.availableEvidenceRefs).toEqual(['primary_interface_consensus']);
    expect(unlockedObs.summary).toContain('2/2 coordinate models');
    expect(unlockedObs.summary).toContain('85%');
  });
});
