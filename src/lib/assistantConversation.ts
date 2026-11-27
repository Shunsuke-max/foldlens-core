import type { AgentDecisionRecord, AssistantDiscussionContext, AssistantHistoryItem, AssistantResponse } from '../types/analysis';
import { assistantContextLabel } from './assistantContext';
import { StoredAssistantResponseSchema } from './analysisSchema';

export const DISCUSSION_PROMPT_VERSION = 'discussion-v2';
export type DiscussionMode = 'assess' | 'explain' | 'alternative' | 'test' | 'compare' | 'summarize' | 'clarify';

const correction = /訂正|違います|正しくは|ではなく|取り消|撤回|correction|actually|i meant|not\b.{1,80}\bbut|retract/i;
const goal = /(?:目的|目標)(?:は|が|として)|調べたい|検討したい|確かめたい|知りたい|解明したい|\b(?:my|our) (?:goal|aim)\b|\b(?:goal|aim) is\b|want to (?:understand|find|study|test)/i;
const hypothesis = /仮説(?:は|です|として|を検討|を考)|(?:という|との)仮説|可能性が|ではないか|かもしれない|\bmy hypothesis\b|\bhypothesis is\b|suspect|might|could be/i;

export function discussionMode(question: string): DiscussionMode {
  if (/簡潔|短く|一言|要約|要点|まとめ|わかりやす|噛み砕|summari[sz]|brief|short|plain language/i.test(question)) return 'summarize';
  if (correction.test(question)) return 'clarify';
  if (/反証|覆す|覆る|反対の根拠|検証|何があれば|結論.*変|falsif|disprov|challenge|test.*hypothes|change.*conclusion/i.test(question)) return 'test';
  if (/別の|他の|ほかの|alternative|another explanation|other possibil/i.test(question)) return 'alternative';
  if (/比較|違い|どちら|どっち|compare|differ|which (?:model|prediction)/i.test(question)) return 'compare';
  if (/なぜ|どうして|理由|根拠|why|explain|reason|evidence (?:for|support)/i.test(question)) return 'explain';
  return 'assess';
}

export function discussionGuidance(question: string) {
  const mode = discussionMode(question);
  const focus: Record<DiscussionMode, string> = {
    assess: 'Answer the current assessment, with the strongest scoped interpretation of current observations.',
    explain: 'Explain why the preceding interpretation follows from specific observations. Add the reasoning the user requested rather than restating scores or the assessment.',
    alternative: 'Develop the strongest competing explanation for the previously discussed hypothesis. Explain the observation that would distinguish the explanations.',
    test: 'Identify a concrete observation that would challenge or change the discussed hypothesis, its expected contrasting outcomes, and why it discriminates.',
    compare: 'Compare the explicitly requested models, regions or explanations on the same evidence and scope. Name meaningful agreement and disagreement.',
    summarize: 'Answer briefly in one to three sentences, using plain language and retaining the essential evidence and qualification. Do not repeat the full assessment.',
    clarify: 'Acknowledge the correction and update the conversational premise. User-stated corrections can clarify intent or labels, but cannot overwrite measured observations.',
  };
  return { mode, focus: focus[mode] };
}

function excerpt(value: string, limit: number) {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

/** A failed live call still addresses the follow-up using current observations. */
export function adaptLocalDiscussion(response: AssistantResponse, question: string, language: 'en' | 'ja'): AssistantResponse {
  if (response.kind === 'biological_background') return response;
  const mode = discussionMode(question);
  let answer = response.answer;
  if (mode === 'alternative') answer = response.alternative;
  if (mode === 'test') answer = response.falsification;
  if (mode === 'summarize') {
    const sentences = response.answer.match(/[^。！？]+[。！？]|.+$/g);
    answer = language === 'ja' && sentences ? sentences.slice(0, 2).join('') : response.answer.split(/(?<=[.!?])\s+(?=[A-Z])/).slice(0, 2).join(' ');
  }
  if (mode === 'explain' && response.evidence.length) {
    const observations = response.evidence.slice(0, 2).map(item => `${item.label} (${item.value}): ${item.interpretation}`).join(' / ');
    answer = language === 'ja' ? `この評価に使っている根拠は、${observations}です。これらは読み込んだ予測の観測値として照合しています。` : `This assessment uses ${observations}. These are observations from the loaded prediction, considered together.`;
  }
  return { ...response, answer: excerpt(answer, 1200) };
}

function target(turn: AgentDecisionRecord) {
  return {
    predictionId: excerpt(turn.predictionId, 120),
    selection: turn.selectionContext ? excerpt(assistantContextLabel(turn.selectionContext) ?? '', 200) || null : null,
    ensembleKey: turn.ensembleContext ? excerpt(turn.ensembleContext.key, 240) : null,
  };
}

function historyResponse(turn: AgentDecisionRecord) {
  const content = {
    turnId: turn.id,
    ...target(turn),
    conclusion: excerpt(turn.response.answer, 1200),
    alternative: excerpt(turn.response.alternative, 700),
    proposedCheck: excerpt(turn.response.falsification, 700),
    source: turn.source,
    evidenceIds: turn.response.evidence.slice(0, 4).map(item => excerpt(item.id, 60)),
  };
  // Bound escaped JSON without cutting through its syntax or removing its target.
  while (JSON.stringify(content).length > 4000) {
    const key = (['conclusion', 'alternative', 'proposedCheck'] as const)
      .reduce((a, b) => content[a].length > content[b].length ? a : b);
    content[key] = excerpt(content[key], Math.max(1, content[key].length - 200));
  }
  return JSON.stringify(content);
}

function terms(text: string) {
  const generic = new Set(['the', 'this', 'that', 'what', 'why', 'which', 'does', 'would', 'could', 'for', 'and', 'how', 'evidence', 'hypothesis', '確認', '説明', '根拠', '仮説', '目的', '最初']);
  return [...new Set(text.toLowerCase().match(/[a-z0-9]+(?:[–—:\-][a-z0-9]+)+|[a-z]{3,}|[\p{Script=Han}]{2,}/gu) ?? [])].filter(term => !generic.has(term));
}

export function buildAssistantConversation(turns: AgentDecisionRecord[], question: string) {
  turns = turns.filter(turn => !turn.requestPending && StoredAssistantResponseSchema.safeParse(turn.response).success);
  const history: AssistantHistoryItem[] = turns.slice(-4).flatMap(turn => [
    { role: 'user', content: excerpt(turn.question, 400) },
    { role: 'assistant', content: historyResponse(turn) },
  ]);
  const statements: AssistantDiscussionContext['userStatements'] = [];
  for (const turn of turns) {
    const kind = correction.test(turn.question) ? 'correction'
      : goal.test(turn.question) && /目的|目標|\bgoal\b|\baim\b/i.test(turn.question) ? 'goal'
      : hypothesis.test(turn.question) ? 'hypothesis' : goal.test(turn.question) ? 'goal' : null;
    if (kind) statements.push({ turnId: turn.id, kind, text: excerpt(turn.question, 400), ...target(turn) });
  }
  const goals = statements.filter(item => item.kind === 'goal');
  const selected = [
    ...goals.slice(0, 1), ...goals.slice(-2),
    ...statements.filter(item => item.kind === 'hypothesis').slice(-2),
    ...statements.filter(item => item.kind === 'correction').slice(-3),
  ];
  const userStatements = selected.filter((item, index) => selected.findIndex(other => other.turnId === item.turnId) === index)
    .sort((a, b) => a.turnId - b.turnId);
  const older = turns.slice(0, Math.max(0, turns.length - 4));
  const queryTerms = terms(question);
  const ranked = older.map((turn, index) => ({ turn, index, score: queryTerms.reduce((score, term) =>
    score + (terms(`${turn.question} ${turn.response.answer}`).includes(term) ? 1 : 0), 0) }))
    .filter(item => item.score > 0).sort((a, b) => b.score - a.score || b.index - a.index);
  const ordinal = question.match(/(?:第|turn\s*|question\s*)(\d+)|([0-9]+)(?:回目|番目)/i);
  const referencedIndex = /最初|初め|はじめ|\bfirst\b|\binitial\b/i.test(question) ? 0 : ordinal ? Number(ordinal[1] ?? ordinal[2]) - 1 : -1;
  const explicit = older[referencedIndex];
  const related = [explicit, ...ranked.slice(0, 3).map(item => item.turn)].filter((item): item is AgentDecisionRecord => Boolean(item));
  const earlierExchanges = related.filter((item, index) => related.findIndex(other => other.id === item.id) === index).slice(0, 3)
    .map(turn => ({ turnId: turn.id, question: excerpt(turn.question, 400), conclusion: excerpt(turn.response.answer, 1200),
      alternative: excerpt(turn.response.alternative, 500), proposedCheck: excerpt(turn.response.falsification, 500),
      ...target(turn), source: turn.source }));
  const discussionContext: AssistantDiscussionContext = { version: 1, totalTurns: turns.length, userStatements, earlierExchanges };
  return { history, discussionContext };
}
