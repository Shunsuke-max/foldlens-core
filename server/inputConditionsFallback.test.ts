import { describe,expect,it } from 'vitest';
import { AssistantResponseSchema,isGroundedAssistantResponse } from '../src/lib/analysisSchema';
import { inputConditionsFallback } from './inputConditionsFallback';
import { inputFixture } from './inputConditions.fixture';
describe('input-condition fallback',()=>{
  it('answers the requested chain with actual counts and distinct missing/empty states',()=>{
    const {facts,dataset}=inputFixture(),answer=inputConditionsFallback('A鎖のMSA、テンプレート、修飾と共有結合の入力JSONを確認してください。','ja',facts,dataset)!;
    expect(answer.answer).toContain('3配列、重複除外2配列');
    expect(answer.answer).toContain('入力は空（0配列）');
    expect(answer.answer).toContain('1件、対応位置2、参照先未読込1件');
    expect(answer.answer).toContain('修飾宣言 1');
    expect(answer.answer).toContain('共有結合宣言は1組');
    expect(answer.answer).not.toContain('protein B');
    expect(answer.answer).not.toContain('ipTM');
    expect(answer.answer).toContain('進化的に独立');
    expect(answer.evidence.map(card=>card.id)).toEqual(['input_conditions','dataset_coverage']);
    expect(AssistantResponseSchema.safeParse(answer).success).toBe(true);
    expect(isGroundedAssistantResponse(answer,facts,dataset)).toBe(true);
  });
  it('does not equate absent input fields or absent chain correspondence with zero',()=>{
    const {facts,dataset}=inputFixture();
    const unknown=inputConditionsFallback('B鎖のMSAを確認してください。','ja',facts,dataset)!;
    expect(unknown.answer).toContain('記載なし（不明）');
    expect(unknown.answer).not.toContain('0配列');
    const unmatched=inputConditionsFallback('chain Z MSA and templates','en',facts,dataset)!;
    expect(unmatched.answer).toContain('does not provide matching');
    expect(unmatched.answer).toContain('does not establish');
  });
  it('explains absent legacy input records and leaves unrelated questions to their existing answer',()=>{
    const {facts,dataset}=inputFixture();delete dataset.inputConditions;
    const missing=inputConditionsFallback('MSAはありますか？','ja',facts,dataset)!;
    expect(missing.answer).toContain('確認できません');
    expect(missing.evidence.map(card=>card.id)).toEqual(['dataset_coverage']);
    expect(inputConditionsFallback('この界面をどう評価しますか？','ja',facts,dataset)).toBeUndefined();
  });
  it('bounds a multi-input explanation and declares the limited rows',()=>{
    const {facts,dataset}=inputFixture(),entry=dataset.inputConditions!.entries[0];
    dataset.inputConditions!.entries=Array.from({length:32},()=>({...entry,entities:[{...entry.entities[0],label:'A'.repeat(120)}]}));
    dataset.inputConditions!.totalInputCount=32;
    const answer=inputConditionsFallback('MSAと修飾を確認してください。','en',facts,dataset)!;
    expect(answer.answer).toContain('Showing 2 of 32');
    expect(AssistantResponseSchema.safeParse(answer).success).toBe(true);
  });
});
