import { describe, expect, it } from 'vitest';
import { answerFindingQuestion } from './findingAnswer';
const context = { claim: 'Local uncertainty', summary: 'Loop A needs inspection', priorityReason: 'Overlaps the interface', evidence: [
  { role: 'supporting' as const, label: 'pLDDT', value: '42', detail: 'Low confidence loop' },
  { role: 'counter' as const, label: 'Coverage', value: 'partial', detail: 'Missing atoms' },
  { role: 'unknown' as const, label: 'Binding', value: 'unknown', detail: 'No experimental evidence' },
] };
describe('selected finding questions', () => {
  it('explains actual priority and supporting observations', () => {
    expect(answerFindingQuestion('Why was this finding prioritized?', context)?.answer).toContain('Overlaps the interface');
    expect(answerFindingQuestion('なぜこの所見が優先されたのですか？', context)?.answer).toContain('42');
  });
  it('keeps counter-evidence and unknowns distinct', () => {
    expect(answerFindingQuestion('What weakens this finding?', context)?.answer).toContain('Missing atoms');
    expect(answerFindingQuestion('提供されたデータだけでは、何を判断できませんか？', context)?.answer).toContain('No experimental evidence');
  });
  it('leaves unrelated questions to the normal analysis', () => expect(answerFindingQuestion('What does this protein do?', context)).toBeUndefined());
});
