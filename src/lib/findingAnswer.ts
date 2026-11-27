import type { AssistantResponse } from '../types/analysis';

export type FindingAnswerContext = {
  claim: string; summary: string; priorityReason?: string;
  evidence: Array<{ role: 'supporting' | 'counter' | 'unknown'; label: string; value: string; detail: string }>;
};

/** Answer only the three supplied-finding questions, without inventing new observations. */
export function answerFindingQuestion(question: string, context?: FindingAnswerContext): AssistantResponse | undefined {
  if (!context) return undefined;
  const why = /(?:なぜ|why).*(?:優先|prioriti|finding|所見)/i.test(question);
  const counter = /弱め|反証|weaken|counter.evidence/i.test(question);
  const unknown = /判断できません|判断できない|不足|cannot.*(?:tell|determine|conclude)|unknown/i.test(question);
  if (!why && !counter && !unknown) return undefined;
  const ja = /[ぁ-んァ-ン一-龠]/.test(question);
  const role = counter ? 'counter' : unknown ? 'unknown' : 'supporting';
  const items = context.evidence.filter(item => item.role === role);
  const details = items.map(item => `${item.label}: ${item.value} — ${item.detail}`).join(' ');
  const noCounter = ja ? '記録された反証はありません。ただし、反証がないことは正しさの証明ではありません。' : 'No counter-evidence is recorded; this is not proof of correctness.';
  return {
    kind: 'confidence_analysis',
    answer: (why ? `${context.claim} ${context.priorityReason ?? context.summary} ${details}` : details || (counter ? noCounter : ja ? 'この所見には追加の不明点が記録されていません。実験的な正しさは判断できません。' : 'No additional unknowns are recorded. Experimental validity cannot be established.')).slice(0, 1200),
    evidence: [],
    alternative: context.evidence.filter(item => item.role === 'counter').map(item => `${item.label}: ${item.value}`).join('; ') || noCounter,
    falsification: context.evidence.filter(item => item.role === 'unknown').map(item => `${item.label}: ${item.value}`).join('; ') || (ja ? '元データと独立した実験で確認してください。' : 'Check the source data and independent experiments.'),
    nextQuestions: ja ? ['この所見を弱める根拠は何ですか？', '提供されたデータだけでは、何を判断できませんか？'] : ['What weakens this finding?', 'What cannot be determined from the supplied data?'],
    caveats: [ja ? '選択した所見に記録された根拠だけを説明しています。初期ルールは実データでの校正が未完了です。' : 'This explains the evidence recorded for the selected finding. Initial rules are not yet calibrated on real data.'],
  };
}
