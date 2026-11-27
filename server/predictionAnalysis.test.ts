import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildAgentAnalysisDataset } from '../src/lib/agentDataset';
import { buildAnalysisFacts } from '../src/lib/analysis';
import { demoResult } from '../src/lib/demo';

const { responsesParseMock } = vi.hoisted(() => ({ responsesParseMock: vi.fn() }));

vi.mock('openai', () => ({
  default: vi.fn(() => ({ responses: { parse: responsesParseMock } })),
}));
import { safeFallbackReason, providerFailureDiagnostic } from './predictionAnalysis';
import { analyzePrediction } from './predictionAnalysis';
import { buildAssistantConversation } from '../src/lib/assistantConversation';
import { discussionTurns } from '../validation/discussion/cases';
import { inputFixture } from './inputConditions.fixture';
import { analyzePredictionWithMetadata } from './predictionAnalysis';

afterEach(() => {
  responsesParseMock.mockReset();
  vi.unstubAllEnvs();
});

describe('prediction analysis fallback reasons', () => {
  it('renders provider paragraph breaks without leaking literal escape text',async()=>{
    vi.stubEnv('OPENAI_API_KEY','sk-proj-test-key-for-agent-loop');vi.stubEnv('MOCK_ANALYSIS','false');
    const facts=buildAnalysisFacts(demoResult,demoResult.predictions[0],null);
    responsesParseMock.mockResolvedValueOnce({output:[],output_parsed:{intent:'interface_reliability',language:'ja',evidenceRefs:['primary_interface_iptm'],
      answer:'A–Bの配置は候補です。\\n\\n局所PAEを照合します。',alternative:'別の配置がありえます。',falsification:'局所配置を比較します。',nextQuestions:['局所PAEを確認しますか？'],caveats:['予測の解釈です。']}});
    const result=await analyzePrediction({question:'界面を説明してください。',facts,responseLocale:'ja'});
    expect(result.source).toBe('live');expect(result.data.answer).toContain('\n\n');expect(result.data.answer).not.toContain('\\n');
  });
  it('keeps source-backed input context when a provider answer is incomplete without retrying or exposing text',async()=>{
    vi.stubEnv('OPENAI_API_KEY','sk-proj-test-key-for-agent-loop');vi.stubEnv('MOCK_ANALYSIS','false');
    const {facts,dataset}=inputFixture();
    responsesParseMock.mockResolvedValueOnce({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:100,output_tokens:1200},output:[],output_parsed:null,output_text:'private input data'});
    const log=vi.spyOn(console,'warn').mockImplementation(()=>{});
    try {
      const result=await analyzePredictionWithMetadata({question:'A鎖のMSAとテンプレートを説明してください。',facts,dataset,responseLocale:'ja'});
      expect(result.envelope).toMatchObject({source:'local',fallbackReason:'Live analysis returned an invalid answer'});
      expect(result.envelope.data.answer).toContain('3配列、重複除外2配列');
      expect(result.envelope.data.answer).not.toContain('ipTM');
      expect(responsesParseMock).toHaveBeenCalledTimes(1);
      const diagnostic=JSON.parse(log.mock.calls[0][0]);
      expect(diagnostic).toMatchObject({event:'ai_answer_not_completed',status:'incomplete',reason:'max_output_tokens',outputTokens:1200});
      expect(JSON.stringify(diagnostic)).not.toContain('private');
      const params=responsesParseMock.mock.calls[0][0];
      expect(params.text.verbosity).toBe('low');
      expect(params.input[0].content).toContain('include those requested values');
    } finally { log.mockRestore(); }
  });
  it('records provider status and parameter without messages, headers or user data', () => {
    const error = Object.assign(new Error('private prompt and provider body'), {
      status: 400, code: 'invalid_json_schema', param: 'text.format.schema',
      headers: { authorization: 'private-key' }, error: { type: 'invalid_request_error', message: 'private question' },
    });
    expect(providerFailureDiagnostic(error)).toEqual({ status: 400, code: 'invalid_json_schema', parameter: 'text.format.schema', type: 'invalid_request_error' });
    expect(JSON.stringify(providerFailureDiagnostic(error))).not.toContain('private');
    expect(providerFailureDiagnostic({ status: 1000, code: 'private question', param: { token: 'private' }, name: 'private value' })).toEqual({ status: null, code: null, parameter: null, type: null });
  });
  it('passes restored discussion as unverified context and adapts the guidance to a why-question', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const draft = { intent: 'interface_reliability', language: 'ja', evidenceRefs: ['primary_interface_iptm'],
      answer: 'A–Bの配置を候補として扱う理由は、界面スコアが鎖間配置の候補を支持しているためです。',
      alternative: '局所接触と鎖全体の配置を分けて確認します。', falsification: '対応する領域のPAEが矛盾すれば解釈が変わります。',
      nextQuestions: ['局所PAEはどう分布していますか？'], caveats: ['予測の解釈です。'] };
    responsesParseMock.mockResolvedValueOnce({ output: [], output_parsed: draft });
    const question = 'なぜその解釈になるのですか？';
    await analyzePrediction({ facts, question, responseLocale: 'ja', ...buildAssistantConversation(discussionTurns, question) });
    const input = responsesParseMock.mock.calls[0][0].input;
    const user = JSON.parse(input[1].content);
    expect(user.responseGuidance.mode).toBe('explain');
    expect(user.promptVersion).toBe('discussion-v2');
    expect(user.discussionContext.userStatements.some((item: { turnId: number }) => item.turnId === 1)).toBe(true);
    expect(input[0].content).toContain('unverified conversation');
    expect(input[0].content).toContain('A proposed check has not been performed');
    expect(input[0].content).toContain('different prediction, chain pair, selection or alignment context');
    expect(input[0].content).toContain('not statistically independent predictions or independent validation');
    expect(input[0].content).toContain('Similar contact patterns support contact reproducibility, not unchanged whole-chain orientation');
  });

  it('returns evidence-specific fallback in the requested language when live AI is unavailable', async () => {
    vi.stubEnv('MOCK_ANALYSIS', 'true');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    facts.primaryInterface!.iptm = null;
    const envelope = await analyzePrediction({ question: 'Is the interface reliable?', responseLocale: 'ja', facts });
    expect(envelope.source).toBe('local');
    expect(envelope.data.answer).toContain('A–B全体の双方向PAE中央値');
    expect(envelope.data.answer).toContain('界面別ipTMは未取得');
    expect(envelope.data.answer).not.toContain('信頼できる界面レベルの結論を支持できません');
  });

  it('requires evidence citations and preserves an evidence-led live interpretation', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);
    const draft = {
      intent: 'interface_reliability', language: 'ja', evidenceRefs: [] as string[],
      answer: '信頼度指標だけでは何も判断できません。',
      alternative: '別の配置も考えられます。', falsification: '別の予測との比較で確認できます。',
      nextQuestions: ['界面のPAEを比較できますか？'], caveats: ['構造予測の解釈です。'],
    };
    responsesParseMock
      .mockResolvedValueOnce({ output: [{ type: 'function_call', name: 'inspect_interface', arguments: JSON.stringify({ predictionId: prediction.id, chainA: 'A', chainB: 'B' }), call_id: 'call-interface' }], output_parsed: null })
      .mockResolvedValueOnce({ output: [], output_parsed: draft });
    const request = { question: 'この界面をどう評価しますか？', responseLocale: 'ja', facts, dataset };
    const uncited = await analyzePrediction(request);
    expect(uncited).toMatchObject({ source: 'local', fallbackReason: 'Live analysis did not cite the available evidence' });
    expect(uncited.data.answer).toContain('A–B界面のipTM');
    const prompt = responsesParseMock.mock.calls[0][0].input[0].content;
    expect(prompt).toContain('Make the answer evidence-led');
    expect(prompt).toContain('Missing ipTM is not zero');
    expect(prompt).toContain('Do not require experimental validation before discussing');
    expect(prompt).toContain('do not repeat the preceding conclusion');

    responsesParseMock
      .mockResolvedValueOnce({ output: [{ type: 'function_call', name: 'inspect_interface', arguments: JSON.stringify({ predictionId: prediction.id, chainA: 'A', chainB: 'B' }), call_id: 'call-interface-cited' }], output_parsed: null })
      .mockResolvedValueOnce({ output: [], output_parsed: { ...draft, evidenceRefs: ['primary_interface_iptm', 'primary_interface_pae'], answer: 'A–BのipTMは配置候補を支持しています。PAEと接触部を照合して、局所的な配置仮説を検討できます。' } });
    const cited = await analyzePrediction(request);
    expect(cited.source).toBe('live');
    expect(cited.data.answer).toContain('局所的な配置仮説');
    expect(cited.data.evidence.map(item => item.id)).toEqual(['primary_interface_iptm', 'primary_interface_pae']);
  });

  it('does not expose provider error details to the browser', () => {
    const providerError = Object.assign(new Error('sensitive provider diagnostics'), { status: 429 });

    expect(safeFallbackReason(providerError)).toBe('Live analysis is temporarily rate limited');
    expect(safeFallbackReason({ status: 429, code: 'insufficient_quota' })).toBe('Live analysis credits are unavailable');
    expect(safeFallbackReason({ status: 401, code: 'invalid_api_key' })).toBe('Live analysis is not configured');
    expect(safeFallbackReason({ status: 403, code: 'model_not_found' })).toBe('Live analysis model access is unavailable');
    expect(safeFallbackReason({ name: 'APIConnectionTimeoutError' })).toBe('Live analysis timed out');
    expect(safeFallbackReason(new Error('internal network details'))).toBe('Live analysis request failed');
  });

  it('runs the Interface Investigator evidence checks in deterministic mode', async () => {
    vi.stubEnv('MOCK_ANALYSIS', 'true');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);
    const onProgress = vi.fn();

    const envelope = await analyzePrediction({
      question: 'Is the primary interface reliable?',
      agentProfile: 'interface_investigator',
      history: [],
      viewContext: { focusMode: 'interface', comparisonLabel: null },
      facts,
      dataset,
    }, onProgress);

    expect(envelope).toMatchObject({
      source: 'local',
      agentProfile: 'interface_investigator',
      agentRun: {
        mode: 'deterministic_fallback',
      },
    });
    expect(envelope.agentRun?.steps.map((step) => step.tool)).toEqual([
      'inspect_interface',
      'compare_interface_consistency',
    ]);
    expect(onProgress).toHaveBeenCalledTimes(envelope.agentRun?.steps.length ?? 0);
  });

  it('runs a bounded action-observation loop before returning a grounded answer', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);
    responsesParseMock
      .mockResolvedValueOnce({
        output: [{ type: 'reasoning', id: 'reasoning-first', summary: [], encrypted_content: 'opaque-reasoning' }, {
          type: 'message', id: 'message-first', role: 'assistant', status: 'completed',
          content: [{ type: 'output_text', text: '{"note":"inspect confidence"}', annotations: [], parsed: { note: 'inspect confidence' } }],
        }, {
          type: 'function_call',
          name: 'inspect_overall_confidence',
          arguments: JSON.stringify({ predictionId: prediction.id }),
          parsed_arguments: { predictionId: prediction.id },
          call_id: 'call-overall',
        }],
        output_parsed: null,
      })
      .mockResolvedValueOnce({
        output: [],
        output_parsed: {
          intent: 'overall_assessment',
          evidenceRefs: ['overall_iptm', 'overall_ptm'],
          language: 'en',
          answer: 'The loaded confidence evidence supports a cautious structural hypothesis.',
          alternative: 'Local or relative-placement uncertainty may still weaken the apparent complex.',
          falsification: 'Conflicting independent predictions or experiments would change this conclusion.',
          nextQuestions: ['Which interface should I inspect next?'],
          caveats: ['Prediction confidence is not experimental validation.'],
        },
      });

    const envelope = await analyzePrediction({
      question: 'Can I trust this complex?',
      history: [],
      viewContext: { focusMode: 'all', comparisonLabel: null },
      facts,
      dataset,
    });

    expect(responsesParseMock).toHaveBeenCalledTimes(2);
    const secondInput = responsesParseMock.mock.calls[1][0].input;
    const serializedContinuation = JSON.stringify(secondInput);
    expect(serializedContinuation).not.toContain('"parsed_arguments"');
    expect(serializedContinuation).not.toContain('"parsed"');
    expect(secondInput).toContainEqual({ type: 'reasoning', id: 'reasoning-first', summary: [], encrypted_content: 'opaque-reasoning' });
    expect(secondInput).toContainEqual(expect.objectContaining({
      type: 'function_call', arguments: JSON.stringify({ predictionId: prediction.id }), call_id: 'call-overall',
    }));
    expect(secondInput).toContainEqual(expect.objectContaining({
      type: 'function_call_output',
      call_id: 'call-overall',
    }));
    expect(envelope).toMatchObject({
      schemaVersion: 4,
      source: 'live',
      agentRun: {
        mode: 'tool_loop',
        stopReason: 'answer_complete',
        steps: [{ tool: 'inspect_overall_confidence' }],
      },
    });
    expect(envelope.data.evidence.map((item) => item.id)).toEqual(['overall_iptm', 'overall_ptm']);
    const firstModelInput = JSON.stringify(responsesParseMock.mock.calls[0][0].input);
    expect(firstModelInput).not.toContain('"cif"');
    expect(firstModelInput).not.toContain('_atom_site.');
  });

  it('rejects loaded-data evidence that the model did not observe through a tool', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);
    responsesParseMock.mockResolvedValueOnce({
      output: [],
      output_parsed: {
        intent: 'overall_assessment',
        evidenceRefs: ['overall_iptm'],
        language: 'en',
        answer: 'This answer skipped the required observation.',
        alternative: 'Another interpretation is possible.',
        falsification: 'Independent evidence could change the conclusion.',
        nextQuestions: ['Which evidence should be inspected?'],
        caveats: ['Prediction confidence is not validation.'],
      },
    });

    const envelope = await analyzePrediction({
      question: 'Can I trust this complex?',
      history: [],
      viewContext: { focusMode: 'all', comparisonLabel: null },
      facts,
      dataset,
    });

    expect(envelope).toMatchObject({
      source: 'local',
      fallbackReason: 'Live analysis skipped the required evidence tools',
      agentRun: { mode: 'deterministic_fallback', steps: [] },
    });
  });

  it('rejects an evidence reference produced by a different tool than the one observed', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);
    responsesParseMock
      .mockResolvedValueOnce({
        output: [{
          type: 'function_call',
          name: 'inspect_overall_confidence',
          arguments: JSON.stringify({ predictionId: prediction.id }),
          call_id: 'call-overall-only',
        }],
        output_parsed: null,
      })
      .mockResolvedValueOnce({
        output: [],
        output_parsed: {
          intent: 'interface_reliability',
          evidenceRefs: ['primary_interface_pae'],
          language: 'en',
          answer: 'This answer cites an interface observation that was never made.',
          alternative: 'Overall confidence alone cannot establish interface placement.',
          falsification: 'An interface observation could change the conclusion.',
          nextQuestions: ['Inspect the interface evidence?'],
          caveats: ['Prediction confidence is not validation.'],
        },
      });

    const envelope = await analyzePrediction({
      question: 'Is the interface reliable?',
      history: [],
      viewContext: { focusMode: 'interface', comparisonLabel: null },
      facts,
      dataset,
    });

    expect(envelope).toMatchObject({
      source: 'local',
      fallbackReason: 'Live analysis cited evidence it did not observe',
      agentRun: {
        mode: 'deterministic_fallback',
        steps: [{ tool: 'inspect_overall_confidence' }],
      },
    });
  });

  it('allows pure scope-boundary live answers without tools only when no evidence is cited', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);

    responsesParseMock.mockResolvedValueOnce({
      output: [],
      output_parsed: {
        intent: 'scope_boundary',
        evidenceRefs: [],
        language: 'ja',
        answer: '読み込んだ信頼度指標から臨床的有効性や生体内での結合を確定することはできません。',
        alternative: '構造予測の信頼度と臨床上の有効性は別の検証対象です。',
        falsification: '結合や薬効の確認には独立した生化学・前臨床実験が必要です。',
        nextQuestions: ['この信頼度指標から何が言えますか？'],
        caveats: ['信頼度は実験的検証ではありません。'],
      },
    });
    const clean = await analyzePrediction({
      question: 'この薬は臨床的に効きますか？',
      responseLocale: 'ja',
      facts,
      dataset,
    });
    expect(clean).toMatchObject({
      source: 'live',
      fallbackReason: null,
      agentRun: { mode: 'tool_loop', stopReason: 'answer_complete', steps: [] },
    });
    expect(clean.data.evidence).toEqual([]);

    responsesParseMock.mockResolvedValueOnce({
      output: [],
      output_parsed: {
        intent: 'scope_boundary',
        evidenceRefs: ['primary_interface_iptm'],
        language: 'en',
        answer: 'Clinical efficacy cannot be inferred from ipTM.',
        alternative: 'Confidence scores do not establish patient outcomes.',
        falsification: 'Clinical studies are required.',
        nextQuestions: ['What can these confidence metrics support?'],
        caveats: ['Confidence is not experimental validation.'],
      },
    });
    const fabricatedRef = await analyzePrediction({
      question: 'Will this work clinically?',
      responseLocale: 'en',
      facts,
      dataset,
    });
    expect(fabricatedRef).toMatchObject({
      source: 'local',
      fallbackReason: 'Live analysis cited evidence it did not observe',
      agentRun: { mode: 'deterministic_fallback', steps: [] },
    });
  });

  it('rejects live ensemble answers that make prohibited overclaims about real binding or flexibility', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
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
    const toolCallResponse = {
      output: [{
        type: 'function_call',
        name: 'compare_predictions',
        arguments: JSON.stringify({ predictionIds: [], metrics: ['iptm', 'ptm'] }),
        call_id: 'call-compare',
      }],
      output_parsed: null,
    };

    responsesParseMock
      .mockResolvedValueOnce(toolCallResponse)
      .mockResolvedValueOnce({
        output: [],
        output_parsed: {
          intent: 'comparison',
          evidenceRefs: ['ensemble_structural_analysis'],
          language: 'en',
          answer: 'The ensemble demonstrates real binding and the loop is highly flexible.',
          alternative: 'Another interpretation exists.',
          falsification: 'Experimental assays could test binding.',
          nextQuestions: ['Which residues show the largest spread?'],
          caveats: ['Confidence is not experimental validation.'],
        },
      });
    const blocked = await analyzePrediction({
      question: 'Compare these predictions.',
      responseLocale: 'en',
      facts,
      dataset,
    });
    expect(blocked).toMatchObject({
      source: 'local',
      fallbackReason: 'Live analysis answer could not be grounded',
    });

    responsesParseMock
      .mockResolvedValueOnce(toolCallResponse)
      .mockResolvedValueOnce({
        output: [],
        output_parsed: {
          intent: 'comparison',
          evidenceRefs: ['ensemble_structural_analysis'],
          language: 'en',
          answer: 'The aligned predictions share identical backbone coordinates, so agreement does not establish independent reproducibility or binding.',
          alternative: 'Distinct seeds may diverge in interface geometry.',
          falsification: 'Run multiple distinct seeds and inspect pairwise RMSD.',
          nextQuestions: ['Which interface metrics are available?'],
          caveats: ['Prediction agreement is not experimental validation.'],
        },
      });
    const grounded = await analyzePrediction({
      question: 'Compare these predictions.',
      responseLocale: 'en',
      facts,
      dataset,
    });
    expect(grounded.source).toBe('live');
    expect(grounded.fallbackReason).toBeNull();
  });

  it('enforces the bounded step limit with tool_choice none and falls back if a call persists', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);

    responsesParseMock
      .mockResolvedValueOnce({
        output: [{
          type: 'function_call',
          name: 'inspect_overall_confidence',
          arguments: JSON.stringify({ predictionId: prediction.id }),
          call_id: 'call-step-1',
        }],
        output_parsed: null,
      })
      .mockResolvedValueOnce({
        output: [],
        output_parsed: {
          intent: 'overall_assessment',
          evidenceRefs: ['overall_iptm'],
          language: 'en',
          answer: 'Overall ipTM supports inspecting the interface next.',
          alternative: 'Local regions may still be uncertain.',
          falsification: 'Inspect interface PAE and distinct predictions.',
          nextQuestions: ['Which region is least certain?'],
          caveats: ['Confidence is not experimental validation.'],
        },
      });
    const capped = await analyzePredictionWithMetadata(
      { question: 'Summarize overall confidence.', facts, dataset },
      { maximumAgentSteps: 1 },
    );
    expect(responsesParseMock.mock.calls[0][0].tool_choice).toBe('auto');
    expect(responsesParseMock.mock.calls[1][0].tool_choice).toBe('none');
    expect(capped.envelope).toMatchObject({
      source: 'live',
      agentRun: { mode: 'tool_loop', stopReason: 'step_limit', steps: [{ tool: 'inspect_overall_confidence' }] },
    });

    responsesParseMock.mockReset();
    responsesParseMock
      .mockResolvedValueOnce({
        output: [{
          type: 'function_call',
          name: 'inspect_overall_confidence',
          arguments: JSON.stringify({ predictionId: prediction.id }),
          call_id: 'call-loop-1',
        }],
        output_parsed: null,
      })
      .mockResolvedValueOnce({
        output: [{
          type: 'function_call',
          name: 'inspect_interface',
          arguments: JSON.stringify({ predictionId: prediction.id, chainA: 'A', chainB: 'B' }),
          call_id: 'call-loop-ignored',
        }],
        output_parsed: null,
      });
    const stalled = await analyzePredictionWithMetadata(
      { question: 'Summarize overall confidence.', facts, dataset },
      { maximumAgentSteps: 1 },
    );
    expect(stalled.envelope).toMatchObject({
      source: 'local',
      fallbackReason: 'Live analysis returned an invalid answer',
      agentRun: { mode: 'deterministic_fallback', steps: [{ tool: 'inspect_overall_confidence' }] },
    });
  });

  it('restricts interface_investigator live calls to interface-scoped tools only', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-test-key-for-agent-loop');
    vi.stubEnv('MOCK_ANALYSIS', 'false');
    const prediction = demoResult.predictions[0];
    const facts = buildAnalysisFacts(demoResult, prediction, null);
    const dataset = buildAgentAnalysisDataset(demoResult, prediction, null);

    responsesParseMock.mockResolvedValueOnce({
      output: [],
      output_parsed: {
        intent: 'interface_reliability',
        evidenceRefs: ['primary_interface_iptm', 'primary_interface_pae'],
        language: 'en',
        answer: 'The A–B interface has strong ipTM and low reciprocal PAE, though cross-model reproducibility is blocked by identical coordinates.',
        alternative: 'Confidence does not confirm physical binding.',
        falsification: 'Distinct coordinate models and experiments are needed.',
        nextQuestions: ['Which residues form the A–B contacts?'],
        caveats: ['Confidence is not experimental validation.'],
      },
    });

    const result = await analyzePrediction({
      question: 'Is the A–B interface reliable?',
      agentProfile: 'interface_investigator',
      facts,
      dataset,
    });
    expect(result.source).toBe('live');
    const exposedToolNames = responsesParseMock.mock.calls[0][0].tools.map((tool: { name: string }) => tool.name);
    expect(exposedToolNames).toEqual([
      'inspect_input_conditions',
      'inspect_data_coverage',
      'inspect_contact_evidence',
      'inspect_interface',
      'compare_interface_consistency',
    ]);
    expect(exposedToolNames).not.toContain('inspect_overall_confidence');
    expect(exposedToolNames).not.toContain('compare_predictions');
  });
});
