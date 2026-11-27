import { localizeAnalysisReason } from './generatedCopy';
import { copy, type UiLocale } from './uiCopy';
import type { AlignmentAnchor } from '../types/ensemble';
export function representationLabel(type: string, locale: UiLocale) {
  const ids = {cartoon:'ui.cartoon',stick:'ui.stick',sphere:'ui.sphere',surface:'ui.surface'} as const;
  return type in ids ? copy(locale, ids[type as keyof typeof ids]) : type;
}
export function colorModeLabel(type: string, locale: UiLocale) {
  if (locale === 'en') return type;
  return ({chain:'鎖ごと',chains:'鎖ごと',confidence:'pLDDT',element:'元素ごと',residue:'残基ごと',custom:'指定色',variability:'モデル間の位置のばらつき'} as Record<string,string>)[type] ?? type;
}
export function contactStateLabel(state: string, locale: UiLocale) {
  if (locale === 'en') return state;
  return ({present:'接触あり',absent:'接触なし',unassessable:'評価不可'} as Record<string,string>)[state] ?? state;
}
export function entityKindLabel(kind: string, locale: UiLocale) {
  if (locale === 'en') return kind;
  return ({protein:'タンパク質鎖',nucleic:'核酸鎖',rna:'RNA鎖',dna:'DNA鎖',ligand:'リガンド',ion:'イオン',unknown:'種類不明'} as Record<string,string>)[kind] ?? kind;
}
export function formatAlignment(anchor: AlignmentAnchor, locale: UiLocale) {
  if (anchor.kind === 'global') return locale === 'ja' ? '構造全体の代表原子（Cα・P・C4′）' : 'Whole structure';
  if (anchor.kind === 'chain') return (locale === 'ja' ? '鎖' : 'Chain ') + anchor.chainId;
  return locale === 'ja' ? `保存した選択範囲・${anchor.residueKeys.length}残基` : `Current selection · ${anchor.residueKeys.length} residues (captured)`;
}
export function researchLabel(key: string, locale: UiLocale) {
  const labels: Record<string,[string,string]> = {
    Created:['Created','作成'], 'Attached AF3 analysis':['Attached AF3 analysis','AF3解析を追加'], 'Explicit consent to this snapshot':['Explicit consent to this snapshot','送信内容を確認して実行'], 'Proposal received; not adopted':['Proposal received; not adopted','提案を取得（検討対象への追加前）'], 'AI request did not complete':['AI request did not complete','AIの実行が未完了'], 'Recovered original request without a new generation':['Recovered original request without a new generation','前回の実行結果を再取得'],
    manual:['Manual entry','手動登録'],uniprot:['UniProt','UniProt'],europepmc:['Europe PMC','Europe PMC'],exact_local:['Exact local identifiers','元データのIDと一致'],unknown:['Unknown','未確認'],mappingNote:['Mapping note','対応付けの補足'],mapping:['Mapping','対応付け'],calculated:['Calculated finding','計算による所見'],reported:['Literature report','文献の報告'],ai_interpretation:['AI interpretation','AIによる解釈'],annotation:['Public annotation','公開データベースの注釈'],observed:['Observation record','観測記録'],
    extracted:['Unreviewed candidate','未確認の候補'],reviewed:['Content reviewed','内容を確認済み'],metadata:['Metadata only','基本情報のみ'],abstract:['Abstract','抄録'],section:['Source section','原文の該当部分'],local:['Local record','端末内の記録'],
    supports:['Supports hypothesis','仮説を支持する'],challenges:['Challenges hypothesis','仮説を弱める'],contextualizes:['Context','背景・条件の補足'],not_assessable:['Not assessable','この根拠だけでは判断できない'],
    draft:['Draft','草案'],under_review:['Under review','検討中'],prioritized:['Prioritized for testing','検証を優先（未検証）'],archived:['Deferred / archived','保留・アーカイブ'],human:['Researcher','研究者'],researcher:['Researcher','研究者'],ai:['AI proposal','AIの提案'],
    success:['Retrieved','取得済み'],partial:['Partial coverage','一部のみ取得'],not_found:['No match in searched scope','該当なし（検索範囲内）'],rate_limited:['Request limit','取得回数の制限'],unavailable:['Unavailable','利用不可'],pending:['Pending / running','待機中・実行中'],complete:['Proposal retrieved','提案取得済み'],failed:['Failed','実行失敗'],
    questions:['Research questions','研究の問い'],evidence:['Evidence','根拠'],sources:['Sources','出典'],hypotheses:['Hypotheses','仮説'],plans:['Validation plans','検証計画'],observations:['Observations','観測結果'],runs:['AI analyses','AI解析'],
    species:['Species','生物種'],accession:['Public identifier','公開ID'],isoform:['Isoform','アイソフォーム'],range:['Construct range','コンストラクト範囲'],modifications:['Modifications','変異・欠失・タグ'],conditions:['Conditions','実験条件'],
    unreviewed:['Not reviewed','未確認'],supported:['Supported','支持する根拠あり'],deferred:['Deferred','保留'],private:['Excluded from default export','標準の書き出し対象外'],public:['Included in export','書き出し対象']
  };
  return labels[key]?.[locale === 'ja' ? 1 : 0] ?? key;
}
export function formatComparability(value: string, locale: UiLocale) {
  if (locale === 'en') return value;
  const match = value.match(/^(species|accession|isoform|range|modifications|conditions): (unknown|differs)$/);
  if (match) return researchLabel(match[1], locale) + '：' + (match[2] === 'unknown' ? '不明' : '異なる');
  if (value === 'shared source — independence not established') return '同じ出典のため、独立した根拠とは確認できません';
  return value;
}

export function paeSelectionLabel(selection: { alignedLabel: string; scoredLabel: string; label: string }, locale: UiLocale) {
  if (locale === 'en') return selection.label;
  if (selection.alignedLabel && selection.scoredLabel) return `${selection.alignedLabel}を基準にした${selection.scoredLabel}`;
  const tokens = selection.label.match(/^scored tokens (\d+–\d+) on aligned tokens (\d+–\d+)$/);
  return tokens ? `トークン${tokens[2]}を基準にしたトークン${tokens[1]}` : selection.label;
}

export function localizeUncertainRegion(region: import('./uncertainty').UncertainRegion, locale: UiLocale) {
  if (locale === 'en') return region;
  const level = {high:'大きい',moderate:'中程度',low:'小さい'}[region.severity];
  const metricLabel = region.metric === 'plddt' ? '平均pLDDT' : region.metric === 'pae' ? '領域内PAE' : region.disagreementSource === 'ensemble-centered' ? 'モデル間の位置のばらつき' : '基準モデルからの平均変位';
  const valueLabel = region.metric === 'plddt' ? `${Math.round(region.value)}・${{high:'非常に低い',moderate:'低い',low:'高い'}[region.severity]}` : `${region.value.toFixed(1)} Å・${region.metric === 'pae' ? '不確かさ' : '配置の違い'}は${level}`;
  const detail = region.metric === 'plddt' ? 'pLDDTは局所構造の予測信頼度であり、鎖全体や界面が正しく配置されているかを示す指標ではありません。' : region.metric === 'pae' ? 'PAEは残基間の相対配置の不確かさを表します。局所構造のpLDDTが高くても、相対配置には不確かさが残る場合があります。' : region.disagreementSource === 'ensemble-centered' ? `${localizeAnalysisReason(region.detail.match(/after (.+?) alignment/)?.[1] ?? region.detail.match(/alignment by (.+?);/)?.[1] ?? '指定した基準', 'ja')}で重ね合わせた後の、モデル群の平均位置からのRMS距離を領域内で平均しています。分子運動の測定ではありません。` : '主鎖を重ね合わせた後の、基準モデルからの変位を平均した代替指標です。分子運動の測定ではありません。';
  const whyItMatters = region.whyItMatters === 'Near the primary interface; uncertainty can change the interaction hypothesis.' ? '主な界面に近いため、相互作用の仮説の解釈に影響する可能性があります。' : region.whyItMatters === 'Chain terminus; assess its confidence and whether it contacts another molecule.' ? '鎖の末端です。予測信頼度と、他の分子に接触しているかを確認してください。' : region.whyItMatters.startsWith('Overlaps ') ? `${region.whyItMatters.slice('Overlaps '.length).replace(/;.*$/, '').replace(/\.$/, '')}と重なるため、その領域の解釈に影響する可能性があります。` : '主な界面から離れていますが、残基単位の構造の解釈には影響する可能性があります。';
  return {...region,metricLabel,valueLabel,detail,whyItMatters};
}

export function researchProviderLabel(provider: string, locale: UiLocale) {
  return provider === 'local' ? (locale === 'ja' ? 'この端末' : 'This device') : researchLabel(provider, locale);
}
