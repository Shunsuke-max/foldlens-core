import { displayDomainName } from './domainLabels';
import type { AssistantEvidence } from '../types/analysis';
import { UI_MESSAGES, type UiLocale } from './uiCopy';

const reasons: Record<string,string> = {
  'Anchor and target chains must be different.':'基準となる鎖と比較する鎖は、別の鎖を選択してください。',
  'The anchor-chain transform could not be fitted.':'基準となる鎖を重ね合わせる変換を求められませんでした。',
  'The target-chain transform could not be fitted.':'比較する鎖を重ね合わせる変換を求められませんでした。',
  'No comparable polymer chains were declared.':'比較できるポリマー鎖の情報がありません。',
  'Reference and moving predictions do not have compatible chain residue signatures.':'基準モデルと比較モデルの鎖・残基が対応していません。',
  'Equivalent-chain permutations exceed the bounded correspondence search.':'同等な鎖の組み合わせが多く、対応付けの探索上限を超えています。',
  'No chain correspondence produced a valid backbone alignment.':'主鎖を重ね合わせられる鎖の対応が見つかりませんでした。',
  'Not enough matching residues to align this selection.':'この選択範囲を重ね合わせるための対応残基が不足しています。',
  'Alignment unavailable: anchor coordinates are collinear or degenerate.':'基準座標が一直線上に並ぶなどの理由で、重ね合わせを求められません。',
  'Within FoldLens heuristic structural agreement thresholds (not validated AF3 criteria).':'FoldLensの初期ルールでは構造の一致の基準内です。検証済みのAF3判定基準ではありません。',
  'Outside at least one FoldLens heuristic structural agreement threshold (not validated AF3 criteria).':'FoldLensの初期ルールで、少なくとも1項目が構造の一致の基準外です。モデルの誤りを認定するものではありません。',
  'Reference prediction.':'基準モデルです。',
  'Reference prediction uses identity chain correspondence.':'基準モデル自身の鎖を対応付けています。',
  'Reference identity mapping.':'基準モデル自身の対応付けです。',
  'Reproducibility not assessable: the loaded predictions share identical backbone coordinates.':'主鎖座標が同一のため、モデル間の一致を評価できません。',
  'Reproducibility not assessable: fewer than two predictions could be structurally aligned.':'重ね合わせられるモデルが2件未満のため、モデル間の一致を評価できません。',
  'Incomplete chains have ambiguous residue correspondence; alignment unavailable.':'一部が欠けた鎖の残基対応を一つに決められず、重ね合わせできません。',
  'Unique partial residue correspondence; missing residues excluded.':'部分的な残基の対応が一つに決まりました。欠けた残基は評価から除いています。',
  'Polymer ATOM heavy-atom contact ≤ 5 Å; primary alternate conformer':'ポリマーのATOMレコードに含まれる重原子間距離5 Å以下を接触とします。代替位置がある場合は主な位置を使用します。',
  'Prediction agreement is not molecular dynamics or experimental validation; duplicate coordinates do not establish independent evidence.':'モデル間の一致は、分子運動の測定や実験による検証ではありません。同じ座標の繰り返しは独立した根拠にはなりません。',
  'Ambiguous equivalent-chain correspondence; residue-specific ensemble analysis is unavailable.':'同等な鎖の対応を一つに決められず、残基ごとのモデル比較は利用できません。',
  'Repeated coordinates are included in descriptive counts; their provenance/independence is not established.':'同じ座標の入力も件数に含みます。予測の由来や独立性は未確認です。',
  'Distinct coordinates do not establish independent evidence.':'座標が異なるだけでは、独立した根拠とは確認できません。',
  'Mapped interface heavy-atom coordinates unavailable.':'対応付けられた界面の重原子座標がありません。',
  'One or both queried residues lack heavy-atom coordinates.':'指定した残基の一方または両方に重原子座標がありません。',
  'Contact observed using the declared definition.':'指定した距離条件で接触が見られます。',
  'Both residues assessed; no contact under the declared definition.':'両方の残基を評価しましたが、指定した距離条件では接触していません。',
  'Residue correspondence unavailable.':'残基の対応付けが確認できません。',
  'Exact confidence token identity missing or ambiguous; no positional fallback.':'信頼度トークンとの対応が不明または曖昧です。番号だけで代わりの値を割り当てることはありません。',
  'Some PAE or token pLDDT values are unavailable.':'一部のPAEまたはトークンのpLDDT値がありません。',
  'Exact confidence token identities; directional PAE and token pLDDT.':'対応を確認したトークンの、各方向のPAEとpLDDTです。',
  'No structural alignment is available for this model.':'このモデルを構造に基づいて重ね合わせることはできません。',
  'Whole-structure backbone alignment':'構造全体の主鎖による重ね合わせ',
  'Whole structure':'構造全体',
};
/** Adapter for canonical deterministic messages and legacy saved results; no word-by-word replacement. */
export function localizeAnalysisReason(value: string, locale: UiLocale): string {
  if (locale === 'en' || !value || /[ぁ-んァ-ン一-龯]/.test(value)) return value;
  if (reasons[value]) return reasons[value];
  const message = Object.values(UI_MESSAGES).find(item => item.en === value);
  if (message) return message.ja;
  let m = value.match(/^(\d+)\/(\d+) predictions aligned by (.+)\. (.+)$/);
  if (m) return m[2]+'モデル中'+m[1]+'モデルを重ね合わせました。'+localizeAnalysisReason(m[4],locale);
  m = value.match(/^(\d+) matched residues; (\d+) anchor residues\. Interface: union of contacting residues\.$/);
  if (m) return '対応残基'+m[1]+'個・重ね合わせの基準となる残基'+m[2]+'個。界面は両モデルのいずれかで接触する残基を対象とします。';
  m = value.match(/^Aligned (\d+) anchor residues and measured (\d+) target residues\.$/);
  if (m) return '基準となる'+m[1]+'残基を重ね合わせ、対象の'+m[2]+'残基を評価しました。';
  m = value.match(/^Chain (.+)$/);
  if (m) return '鎖'+m[1];
  // The untranslated original remains available as diagnostic/source content, never partially translated.
  return '解析条件に関する補足（原文）：'+value;
}

const evidenceLabels: Record<string,string> = {
  'interface-iptm':'鎖ペアのipTM','interface-pae':'双方向PAEの中央値','interface-contacts':'座標上の接触',
  'local-plddt':'局所pLDDT','selected-pae':'選択範囲の双方向PAE中央値','domain-pae':'領域間の相対配置',
  ranking_score:'ランキングスコア',ptm:'pTM',overall_iptm:'全体ipTM',clash_flag:'衝突判定',
  input_conditions:'AF3の入力条件',dataset_coverage:'解析対象の範囲',ensemble_structural_analysis:'モデル間の構造比較',
  ensemble_contact_persistence:'接触が見られるモデル数',active_structure_selection:'選択中の構造範囲',
  selected_local_plddt:'選択範囲の平均pLDDT',
};
const descriptions: Record<string,string> = {
  'Strong interface-level confidence':'この鎖ペアの相対配置に関する予測信頼度は高めです。',
  'Moderate interface-level confidence':'この鎖ペアの相対配置に関する予測信頼度は中程度です。',
  'Weak interface-level confidence':'この鎖ペアの相対配置に関する予測信頼度は低めです。',
  'Inspect this uncertain structural region':'局所構造の信頼度が低い領域として確認してください。',
  'Very high local confidence':'局所構造の予測信頼度は非常に高い区分です。',
  'Confident local structure':'局所構造の予測信頼度は高い区分です。',
  'Inspect local geometry cautiously':'局所構造を慎重に解釈してください。',
  'Best local PAE cell; not a representative error for the chain pair':'対象範囲で最も小さいPAE値です。鎖ペア全体を代表する値ではありません。',
  'Polymer heavy-atom proximity within 5 Å in the loaded coordinates; not binding or affinity evidence':'読み込んだ座標で、ポリマー重原子が5 Å以内に近接しています。結合や親和性の根拠ではありません。',
  'Range across the loaded predictions; agreement is separate from experimental validation':'読み込んだモデル間の値の範囲です。一致は実験による検証とは異なります。',
  'Global fold-level confidence':'モデル全体の構造に関する予測信頼度です。',
  'Overall interface confidence across the prediction':'このモデル全体の界面に関する予測信頼度です。',
  'Ranks this prediction within the loaded job':'同じジョブ内でモデルを順位付けする値です。',
  'Inspect local geometry before interpretation':'重大な立体衝突が報告されています。局所構造を確認してください。',
  'No summary-level clash was reported':'サマリーに重大な立体衝突は報告されていません。',
  'MSA counts, template mappings, modifications and declared bonds describe input context; they do not establish binding or independent evolutionary support.':'MSAの配列数、テンプレートの対応位置、修飾、共有結合は入力で指定された情報です。結合や進化的に独立した支持を確定する値ではありません。',
  'Source-file inventory unavailable for this saved analysis.':'この保存データには、元ファイルの一覧がありません。',
};
export function localizeAssistantEvidence(item: AssistantEvidence, locale: UiLocale, domains: import('../types/analysis').DomainFact[] = []): AssistantEvidence {
  if (locale === 'en') return item;
  let label = displayDomainName(evidenceLabels[item.id] ?? item.label, domains, locale);
  let interpretation = descriptions[item.interpretation] ?? item.interpretation;
  let value = ({'Not flagged':'重大な立体衝突の報告なし',Flagged:'重大な立体衝突の報告あり',Unavailable:'評価不可','Not available':'データなし'} as Record<string,string>)[item.value] ?? item.value;
  if (item.id === 'ensemble_metric_comparison') value = value.replace(/(^| · )rank /g, '$1ランキングスコア ');
  // Semantic labels from the canonical catalogue may carry chain-pair prefixes.
  const suffixes: Array<[RegExp,string]> = [
    [/^(.+) reciprocal median PAE$/,'双方向PAEの中央値'],[/^(.+) minimum PAE$/,'最小PAE'],[/^(.+) coordinate contacts$/,'座標上の接触'],[/^(.+) interface consistency$/,'界面の接触の一致'],[/^(.+) joint evidence$/,'残基対の根拠']
  ];
  for (const [pattern,text] of suffixes) { const match=item.label.match(pattern);if(match){label=match[1]+'・'+text;break;} }
  if (item.label === 'Clash flag') label='衝突判定';
  if (item.label === 'Local pLDDT') label='局所pLDDT';
  if (item.label === 'Selected reciprocal median PAE') label='選択範囲の双方向PAE中央値';
  if (item.label === 'Ranking score') label='ランキングスコア';
  if (item.label === 'Overall ipTM') label='全体ipTM';
  if (item.label === 'AF3 input conditions') label='AF3の入力条件';
  if (item.label === 'Analysis coverage') label='解析対象の範囲';
  if (item.label === 'Contact persistence') label='接触が見られるモデル数';
  let match = interpretation.match(/^(.+) scored on (.+): ([\d.]+|—) Å · reverse ([\d.]+|—) Å(?: · (\d+)% ≤5 Å)?$/);
  if (match) interpretation=match[2]+'を基準にした'+match[1]+'のPAE平均：'+match[3]+' Å・逆方向：'+match[4]+' Å'+(match[5] ? '・PAEが5 Å以下の割合：'+match[5]+'%' : '');
  match=interpretation.match(/^(.+) on (.+): ([\d.]+|—) Å · reverse ([\d.]+|—) Å$/);
  if (match) interpretation=match[2]+'を基準にした'+match[1]+'のPAE平均：'+match[3]+' Å・逆方向：'+match[4]+' Å';
  match=interpretation.match(/^Relative to (.+)$/);
  if (match) interpretation='相対配置の比較対象：'+displayDomainName(match[1], domains, locale);

  const labels: Record<string,string> = {'Active structure selection':'選択中の構造範囲','Selected local pLDDT':'選択範囲の平均pLDDT','Nearest region placement':'近接領域との相対配置','Atom distance':'原子間距離','Minimum heavy-atom distance':'重原子間の最短距離','Minimum atom distance':'原子間の最短距離'};
  label = labels[label] ?? label;
  match = item.label.match(/^(\d+) prediction comparison$/);
  if (match) label=match[1]+'モデルの指標の範囲';
  match = item.label.match(/^Alignment vs (.+)$/);
  if (match) label=match[1]+'との重ね合わせ';
  match = item.label.match(/^Ensemble RMSD · (.+)$/);
  if (match) label='モデル間のRMSD・'+localizeAnalysisReason(match[1],locale);
  const values: Array<[RegExp,(...parts:string[])=>string]> = [
    [/^(\d+)\/(\d+) input records$/, (a,b)=>b+'件中'+a+'件の入力情報'],
    [/^(\d+)\/(\d+) models$/, (a,b)=>b+'モデル中'+a+'モデル'],
    [/^(\d+) residue pairs$/, a=>a+'残基対'],
    [/^(\d+)\/(\d+) models similar$/, (a,b)=>b+'モデル中'+a+'モデルで類似'],
    [/^(\d+)\/(\d+) mapped · (\d+) contacts$/, (a,b,c)=>b+'対中'+a+'対を対応付け・接触'+c+'対'],
    [/^([\d.]+) · range ([\d.]+)–([\d.]+)$/, (a,b,c)=>a+'・範囲 '+b+'–'+c],
    [/^Anchor (.+) · global (.+) · interface (.+)$/, (a,b,c)=>'基準領域 '+a+'・全体 '+b+'・界面 '+c],
  ];
  for (const [pattern,format] of values) { const m=value.match(pattern);if(m){value=format(...m.slice(1));break;} }
  const interpretations: Array<[RegExp,(...parts:string[])=>string]> = [
    [/^(\d+) files used · (\d+) retained · (\d+) not loaded; retained does not mean analyzed$/, (a,b,c)=>a+'ファイルを解析に使用・'+b+'ファイルを保存・'+c+'ファイルは未読込。保存しただけのファイルは解析済みではありません。'],
    [/^Probability on coordinate contacts: (.+); AF3 probability uses representative-atom 8 Å, coordinate contacts use heavy-atom 5 Å\.$/, a=>'座標上の接触対の平均接触確率：'+(a==='unavailable'?'データなし':a)+'。AF3の接触確率は代表原子間8 Å、座標上の接触は重原子間5 Åの定義です。'],
    [/^Median contact overlap (\d+)% · confidence-supported (\d+)\/(\d+)$/, (a,b,c)=>'接触一致率の中央値 '+a+'%・信頼度指標を評価できる'+c+'モデル中'+b+'モデルで支持'],
    [/^Medians to the reference; (\d+)\/(\d+) aligned\. Prediction agreement is not experimental validation\.$/, (a,b)=>'基準モデルに対する中央値です。'+b+'モデル中'+a+'モデルを重ね合わせています。モデル間の一致は実験による検証ではありません。'],
    [/^Observed among assessable predictions; polymer heavy-atom contact ≤ 5 Å, not validated binding\.$/, ()=>'評価可能なモデルのうち接触が見られる件数です。ポリマーの重原子間距離5 Å以下を接触とし、結合を実験で検証したものではありません。'],
    [/^(\d+) selected targets$/, a=>'選択対象'+a+'件'],
    [/^(\d+) residues · (\d+) atoms · (\d+)\/(\d+) residues mapped to confidence tokens$/, (a,b,c,d)=>a+'残基・'+b+'原子。'+d+'残基中'+c+'残基が信頼度トークンに対応しています。'],
    [/^(\d+)\/(\d+) mapped tokens have pLDDT; token-weighted mean, not an atom-specific score$/, (a,b)=>'対応する'+b+'トークン中'+a+'トークンにpLDDTがあります。トークンごとの平均であり、原子ごとのスコアではありません。'],
    [/^(.+) ↔ (.+) · (\d+) contacts at ≤([\d.]+) Å$/, (a,b,c,d)=>a+' ↔ '+b+'・'+d+' Å以下の接触'+c+'対'],
    [/^(\d+) representative atoms · chains (.+)$/, (a,b)=>'代表原子'+a+'個・鎖の対応 '+b],
  ];
  for (const [pattern,format] of interpretations) { const m=interpretation.match(pattern);if(m){interpretation=format(...m.slice(1));break;} }
  return {...item,label,value,interpretation};
}

export function localizeTraceStep(step: import('../types/analysis').AgentTraceStep, locale: UiLocale) {
  if (locale === 'en') return step;
  const titles: Record<string,string> = {inspect_input_conditions:'AF3の入力条件を確認',inspect_data_coverage:'元ファイルと解析範囲を確認',inspect_contact_evidence:'接触確率・座標・信頼度を比較',inspect_overall_confidence:'全体の予測信頼度を確認',inspect_interface:'界面の根拠を確認',find_uncertain_regions:'不確かな領域を確認',inspect_selected_region:'選択領域を確認',compare_predictions:'読み込んだモデルを比較',compare_interface_consistency:'界面の接触の一致を確認'};
  let observation = step.observation;
  let m = observation.match(/^(.+): ipTM (.+), reciprocal median PAE (.+), (\d+) residue contacts\.$/);
  if (m) observation=`${m[1]}：ipTM ${m[2]}・双方向PAEの中央値 ${m[3]}・接触する残基対${m[4]}個。`;
  m = observation.match(/^(.+): ipTM (.+), reciprocal median PAE (.+), coordinate contacts unavailable\.$/);
  if (m) observation=`${m[1]}：ipTM ${m[2]}・双方向PAEの中央値 ${m[3]}・座標上の接触は評価できません。`;
  m = observation.match(/^(.+): (\d+)\/(\d+) coordinate models have similar contacts; median contact overlap (\d+)%\.$/);
  if (m) observation=`${m[1]}：${m[3]}モデル中${m[2]}モデルに類似した接触が見られます。接触一致率の中央値は${m[4]}%です。`;
  m = observation.match(/^(.+): interface reproducibility cannot be assessed because distinct coordinate predictions are unavailable\.$/);
  if (m) observation=`${m[1]}：異なる座標セットが不足しているため、モデル間の界面の一致を評価できません。`;
  return {...step,title:titles[step.tool]??'解析手順',observation};
}
