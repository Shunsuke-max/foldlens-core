import { describe, expect, it } from 'vitest';
import { localizeFinding, localizeFindingStatus } from './findingLocalization';
import type { Finding } from '../types/findings';

const finding = {
  id: 'f1', type: 'interface_reproducibility', subject: { label: 'Interface A–B', chainIds: ['A', 'B'], predictionIds: ['p1', 'p2'], residueRanges: [] },
  claim: 'The A–B interface is reproduced across 2 of 2 comparable predictions.', summary: 'Multiple independent predictions retain a similar local contact pattern.', status: 'supported',
  assessability: { state: 'assessable', evaluatedPredictionCount: 2, totalPredictionCount: 2, independentCoordinateSetCount: 2, missingInputs: [], exclusions: [] },
  supportingEvidence: [{ id: 'e1', role: 'supporting', kind: 'interface_consensus_count', label: 'Predictions reproducing the interface', displayValue: '2/2', detail: '2 of 2 contact-comparable predictions meet the versioned contact-overlap rule.', predictionIds: ['p1', 'p2'], chainIds: ['A', 'B'], residueRanges: [], methodId: 'interface-consensus-v1', thresholdRefs: [], availability: 'available', inspectAction: { type: 'none' } }],
  counterEvidence: [], unknowns: [], inspectActions: [], priority: { tier: 3, score: 800, reason: '' },
  provenance: { engineVersion: 'v1', ruleVersion: 'v1', generatedAt: '', resultFingerprint: '', methodIds: [], thresholdSetId: 't1', predictionIds: ['p1', 'p2'], wordingSource: 'deterministic_template' },
} satisfies Finding;

describe('localizeFinding', () => {
  it('localizes display copy without changing identifiers or measurements', () => {
    const localized = localizeFinding(finding, 'ja');
    expect(localized.id).toBe(finding.id);
    expect(localized.supportingEvidence[0].displayValue).toBe('2/2');
    expect(localized.claim).toContain('鎖A–B間の界面');
    expect(localized.supportingEvidence[0].detail).toContain('2モデル中2モデル');
  });

  it('returns the canonical finding in English', () => {
    expect(localizeFinding(finding, 'en')).toBe(finding);
  });

  it('keeps an insufficient interface claim inside the prediction boundary', () => {
    const insufficient = {
      ...finding,
      status: 'insufficient_data',
      claim: 'The A–B interface is present, but cross-model reproducibility cannot be assessed.',
    } satisfies Finding;
    expect(localizeFinding(insufficient, 'ja').claim).toContain('モデル間の一致を評価するデータが不足');
  });

  it('uses natural Japanese status labels without implying structural safety', () => {
    expect(localizeFindingStatus('supported', 'ja')).toBe('この所見を支持する計算結果あり');
    expect(localizeFindingStatus('quality_warning', 'ja')).toBe('データ上の注意点');
  });
});
