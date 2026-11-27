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
});
