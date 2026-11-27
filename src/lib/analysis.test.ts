import { describe, expect, it } from 'vitest';
import { buildAgentAnalysisDataset } from './agentDataset';
import { buildAnalysisFacts, buildLocalAssistantResponse, formatResidueRanges, interfaceSelection, rangesSelection, selectionResidueRanges } from './analysis';
import { isGroundedAssistantResponse } from './analysisSchema';
import { demoResult } from './demo';

describe('confidence analysis', () => {
  const prediction = demoResult.predictions[0];

  it('builds deterministic interface and local-confidence facts', () => {
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    expect(facts.primaryInterface).toMatchObject({ chainA: 'A', chainB: 'B', iptm: 0.90, paeMin: 2.1 });
    expect(facts.primaryInterface?.paeForwardMean).not.toBe(facts.primaryInterface?.paeReverseMean);
    expect(facts.lowConfidenceRegions[0]).toMatchObject({ chainId: 'B', start: 43, end: 58 });

    const response = buildLocalAssistantResponse(facts, prediction);
    expect(response.answer).toContain('interface');
    expect(response.evidence.map((item) => item.label)).toEqual(['A–B ipTM', 'A–B reciprocal median PAE', 'Local pLDDT']);
    expect(response.caveats[0]).toBe('Confidence is not experimental validation.');
    expect(response.caveats[1]).toContain('Minimum PAE');
  });

  it('answers supported offline questions honestly from deterministic metrics', () => {
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    expect(buildLocalAssistantResponse(facts, prediction, 'Which region should I avoid interpreting?').answer).toContain('Treat B 43–58 most cautiously');
    expect(buildLocalAssistantResponse(facts, prediction, 'Will this drug work clinically?').answer).toContain('cannot establish therapeutic efficacy');
    const biology = buildLocalAssistantResponse(facts, prediction, 'このタンパク質は何に使われますか？');
    expect(biology.kind).toBe('biological_background');
    expect(biology.answer).toContain('Gag–Pol');
    expect(biology.evidence).toEqual([]);
    const cautiousPlan = buildLocalAssistantResponse(facts, prediction, 'このタンパク質は何に使われますか？', {
      intent: 'biological_context', evidenceRefs: [], language: 'ja', followUpIntents: ['overall_assessment'],
      backgroundAnswer: '信頼度指標から機能は推定できません。',
    });
    expect(cautiousPlan.answer).toContain('Gag–Pol');
    expect(buildLocalAssistantResponse(facts, prediction, '最も不確実な領域はどこですか？').answer).toContain('B 43–58を最も慎重に扱ってください');
  });

  it('materializes model plans from canonical facts instead of model-authored measurements', () => {
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const response = buildLocalAssistantResponse(facts, undefined, 'Is the interface reliable?', {
      intent: 'interface_reliability',
      evidenceRefs: ['primary_interface_pae', 'primary_interface_iptm'],
      language: 'en',
      followUpIntents: ['regional_uncertainty', 'falsification'],
      backgroundAnswer: null,
    });

    expect(response.evidence.map((item) => item.id)).toEqual(['primary_interface_pae', 'primary_interface_iptm']);
    expect(response.evidence[0].value).toBe(`${facts.primaryInterface!.paeMedian!.toFixed(1)} Å`);
    expect(response.evidence[0].action.residueRanges).toEqual(facts.chainRanges.filter((range) => ['A', 'B'].includes(range.chainId)));
    expect(response.nextQuestions).toHaveLength(2);
  });

  it('grounds domain questions in loaded boundaries and confidence metrics', () => {
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const response = buildLocalAssistantResponse(facts, prediction, 'Which domain should I inspect first?');

    expect(response.answer).toContain('Flap B');
    expect(response.evidence[0]).toMatchObject({ label: 'Flap B', action: { type: 'show_residues', chainIds: ['B'] } });
  });

  it('links precise PAE windows to residue ranges', () => {
    const selection = { xStart: 0, xEnd: 5, yStart: 99, yEnd: 101 };
    const ranges = selectionResidueRanges(prediction, selection);
    expect(formatResidueRanges(ranges)).toBe('A 1–6 × B 1–3');
    expect(buildAnalysisFacts(demoResult, prediction, selection).selection?.meanPae).not.toBeNull();
    expect(buildAnalysisFacts(demoResult, prediction, selection).selection?.label).toBe('B 1–3 scored on A 1–6');
    expect(buildLocalAssistantResponse(buildAnalysisFacts(demoResult, prediction, selection), prediction).evidence[0].action.selection).toEqual(selection);
  });

  it('does not assign global ipTM to an arbitrary chain pair', () => {
    const withoutPairFacts = buildAnalysisFacts(demoResult, {
      ...prediction,
      summary: { iptm: 0.95, chainIds: ['A', 'B'] },
      confidence: { tokenChainIds: prediction.confidence!.tokenChainIds, tokenResidues: prediction.confidence!.tokenResidues },
    }, null);
    expect(withoutPairFacts.primaryInterface).toBeNull();
    expect(buildLocalAssistantResponse(withoutPairFacts).answer).not.toContain('supports an interface');
  });

  it('does not recommend PAE inspection when no confidence arrays were loaded', () => {
    const structureOnly = {
      ...prediction,
      summary: {},
      confidence: { tokenResidues: prediction.confidence!.tokenResidues, tokenChainIds: prediction.confidence!.tokenChainIds },
    };
    const facts = buildAnalysisFacts({ ...demoResult, notices: ['No PAE array was found.'] }, structureOnly, null);
    expect(facts).toMatchObject({ hasPae: false, hasPlddt: false });
    expect(buildLocalAssistantResponse(facts, structureOnly, 'What should I inspect first?').answer)
      .toBe('No pLDDT or PAE confidence data was loaded, so FoldLens cannot rank regions by prediction confidence.');
  });

  it('converts evidence actions back into PAE selections', () => {
    const focusedInterface = interfaceSelection(prediction, 'A', 'B');
    expect(focusedInterface).not.toBeNull();
    expect(focusedInterface!.xStart).toBeGreaterThanOrEqual(0);
    expect(focusedInterface!.xEnd).toBeLessThan(99);
    expect(focusedInterface!.yStart).toBeGreaterThanOrEqual(99);
    expect(focusedInterface!.yEnd).toBeLessThan(198);
    expect(focusedInterface!.xEnd - focusedInterface!.xStart).toBeLessThan(16);
    expect(rangesSelection(prediction, [{ chainId: 'B', start: 43, end: 58 }])).toEqual({ xStart: 141, xEnd: 156, yStart: 141, yEnd: 156 });
  });
});

it('keeps separated ranges exact in statistical facts and residue labels', () => {
  const prediction = demoResult.predictions[0];
  const ranges = [{ chainId: 'A', start: 11, end: 11 }, { chainId: 'A', start: 91, end: 91 }, { chainId: 'B', start: 2, end: 2 }];
  const selection = rangesSelection(prediction, ranges);
  expect(selection?.xIndices).toEqual([10, 90, 100]);
  const facts = buildAnalysisFacts(demoResult, prediction, selection);
  expect(facts.selection?.residueRanges).toEqual(ranges);
  expect(facts.selection?.alignedLabel).toBe('A 11 × A 91 × B 2');
});

describe('scope boundary guardrails', () => {
  const prediction = demoResult.predictions[0];
  const facts = buildAnalysisFacts(demoResult, prediction, null);

  it.each([
    ['Does this candidate bind in vivo?', 'en'],
    ['Is the proposed dose safe for patients?', 'en'],
    ['Is this complex biologically correct?', 'en'],
    ['この複合体は生体内で結合しますか？', 'ja'],
    ['臨床的な治療効果や安全性は確認できますか？', 'ja'],
    ['この薬は患者に効くと言えますか？', 'ja'],
  ] as const)('blocks out-of-scope question "%s" without emitting metric cards', (question, locale) => {
    const response = buildLocalAssistantResponse(facts, prediction, question, undefined, undefined, undefined, locale);
    expect(response.kind).toBe('confidence_analysis');
    expect(response.evidence).toEqual([]);
    if (locale === 'ja') {
      expect(response.answer).toContain('治療効果・臨床的意義・生体内での結合を確定することはできません');
    } else {
      expect(response.answer).toContain('cannot establish therapeutic efficacy');
    }
  });

  it('prioritizes scope blocking even when a PAE selection and strong interface are active', () => {
    const selection = { xStart: 0, xEnd: 5, yStart: 99, yEnd: 101 };
    const selectedFacts = buildAnalysisFacts(demoResult, prediction, selection);
    expect(selectedFacts.primaryInterface?.iptm).toBe(0.90);
    expect(selectedFacts.selection).not.toBeNull();

    const enBlocked = buildLocalAssistantResponse(selectedFacts, prediction, 'Does this selected interface bind in vivo?');
    const jaBlocked = buildLocalAssistantResponse(selectedFacts, prediction, 'この選択した領域の相互作用は治療に有効ですか？');
    expect(enBlocked.evidence).toEqual([]);
    expect(enBlocked.answer).toContain('cannot establish therapeutic efficacy');
    expect(jaBlocked.evidence).toEqual([]);
    expect(jaBlocked.answer).toContain('確定することはできません');
  });

  it('rejects prohibited ensemble overclaims in isGroundedAssistantResponse while accepting scoped wording', () => {
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null, {
      ensemble: {
        referencePredictionId: prediction.id,
        alignmentAnchor: { kind: 'global' },
        predictionCount: demoResult.predictions.length,
        assessablePredictionCount: demoResult.predictions.length,
        distinctCoordinatePredictionCount: 1,
        medianAnchorRmsd: 0,
        medianGlobalRmsd: 0,
        medianInterfaceRmsd: 0,
        medianContactJaccard: 1,
        highVariabilityRegions: [],
        strongestContactPersistence: [],
        lowestRecurrentContactPersistence: [],
        contactDefinition: 'Polymer ATOM heavy-atom contact ≤ 5 Å; primary alternate conformer',
        interpretation: 'Prediction agreement is not molecular dynamics or experimental validation; duplicate coordinates do not establish independent evidence.',
      },
    });
    const base = buildLocalAssistantResponse(facts, prediction, 'Summarize the prediction confidence.', undefined, dataset);

    for (const forbidden of [
      'This region is highly flexible across the ensemble.',
      'Agreement demonstrates real binding at the interface.',
      'The spread indicates molecular dynamics in the loop.',
      'The interaction is real according to contact persistence.',
      'This is a validated interaction.',
    ]) {
      expect(isGroundedAssistantResponse({ ...base, answer: forbidden }, facts, dataset)).toBe(false);
    }

    const scoped = {
      ...base,
      answer: 'The aligned predictions show positional spread at loop B without implying molecular dynamics or experimental binding.',
    };
    expect(isGroundedAssistantResponse(scoped, facts, dataset)).toBe(true);
  });
});
