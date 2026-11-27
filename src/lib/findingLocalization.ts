import type { AppLocale } from '../types/locale';
import type { Finding, FindingEvidenceItem, FindingStatus, FindingType } from '../types/findings';
import { localizeAnalysisReason } from './generatedCopy';
import { localizeNotice } from './noticeLocalization';

const labels: Record<string, string> = {
  provided_experimental_validation: '実験による検証', ensemble_scope: '評価できる範囲と独立性',
  prediction_count: '比較可能なモデル数', independent_coordinate_sets: '異なる座標セット数',
  structural_comparability: '構造を比較できるモデル数', dominant_cluster_size: '最大のモデル群に含まれるモデル数',
  input_notice: '入力データの注意点', interface_consensus_count: '類似した界面の接触を持つモデル数',
  contact_jaccard: '接触一致率の中央値', interface_pae: '界面PAEの中央値', interface_iptm: 'ipTMの中央値',
  interface_nonconsensus_count: '界面の接触パターンが異なるモデル数', interface_assessability: '接触を比較できるモデル数',
  provided_pae_availability: 'PAEデータがないモデル数', interface_rmsd: '界面RMSDの中央値',
  global_rmsd: '全体RMSDの中央値', outlier_local_agreement: '局所的な界面の類似性',
  uncertainty_interface_overlap: '界面と重なる領域', local_plddt: '平均pLDDT', local_pae: '領域内のPAE',
};
const details: Record<string, string> = {
  provided_experimental_validation: 'この解析には、実験による検証のデータが含まれていません。',
  prediction_count: 'モデル間の一致を調べるには、異なる座標を持つ比較可能なモデルが少なくとも2件必要です。予測実行の独立性は別に確認してください。',
  independent_coordinate_sets: '同一の座標を繰り返し読み込んでも、モデル間の一致を独立に支持する根拠にはなりません。',
  structural_comparability: '共通する残基の対応付けや重ね合わせに必要な情報が不足しているため、構造を比較できません。',
  dominant_cluster_size: '共通する配置とみなすには、比較可能なモデルの過半数が同じ構造群に含まれる必要があります。',
  contact_jaccard: '重原子の接触パターンを、解析ルールで選んだ基準モデルと比較しています。',
  interface_pae: 'PAEは相対配置の不確かさを表します。実験的な相互作用を示す値ではありません。',
  interface_iptm: 'ipTMは鎖間配置の予測信頼度を解釈する参考指標です。実験的な結合を示す値ではありません。',
  interface_nonconsensus_count: '接触を比較できるモデルの一部では、基準と類似した界面の接触パターンが見られません。',
  interface_assessability: 'モデル間の接触を比較するには、異なる座標セットで評価可能な接触マップが少なくとも2つ必要です。予測実行の独立性は未確認です。',
  provided_pae_availability: '一部のモデルにはPAEデータがありません。座標に基づく比較とは分けて評価しています。',
  interface_rmsd: '指定した基準で構造を重ね合わせた後に、界面の残基を評価しています。界面だけの追加の重ね合わせは行っていません。',
  global_rmsd: '複合体全体の配置は、局所的な界面よりもモデル間で大きく異なります。',
  prediction_outlier: '現在の構造一致の判定基準から外れています。この基準はFoldLensの初期ルールで、モデルが誤っていることを示すものではありません。',
  outlier_local_agreement: '全体の配置が多数派と異なっていても、局所的な界面は類似している場合があります。',
  uncertainty_interface_overlap: 'この領域は、読み込んだモデルの界面に含まれる残基の範囲と重なっています。',
  local_plddt: 'pLDDTは局所構造の予測信頼度を表します。鎖全体や界面の相対配置はPAEで別に確認してください。',
  local_pae: 'PAEは残基間の相対配置の不確かさを表します。局所pLDDTが高い領域でも、相対配置が不確かな場合があります。',
  local_disagreement: '重ね合わせ後の座標の違いを評価しています。モデル間の差は、分子運動や時間変化を測定した結果ではありません。',
};

function qualityVariant(f: Finding) {
  const kinds = new Set(f.counterEvidence.map(e => e.kind));
  if (kinds.has('prediction_count')) return 'single';
  if (kinds.has('independent_coordinate_sets')) return 'repeated';
  if (kinds.has('structural_comparability')) return 'blocked';
  if (kinds.has('dominant_cluster_size')) return 'noMajority';
  return kinds.has('input_notice') ? 'partial' : 'empty';
}
function boundary(f: Finding) {
  if (f.type === 'prediction_outlier') return '多数派と配置が異なることだけでは、そのモデルが誤っているとは判断できません。';
  if (f.type === 'local_uncertainty') return 'この指標だけでは、周囲の界面や構造が誤っているとは判断できません。';
  if (f.type === 'analysis_quality') return ({
    single: 'モデルが1件だけのため、モデル間の一致は評価できません。',
    repeated: '独立した予測実行から得られた構造間の一致は確認できません。',
    blocked: '比較から除外されたモデルについて、構造の一致は評価できません。',
    noMajority: 'どの配置が実際の分子系を代表するかは、このモデル群だけでは判断できません。',
    partial: '不足しているデータが必要な項目は評価できません。',
    empty: '優先表示の判定基準を満たさないことは、意味のある構造的特徴がないことを示すものではありません。',
  })[qualityVariant(f)];
  return '予測モデル間の一致だけでは、実験的な結合や生物学的機能は判断できません。';
}
function findingDetail(value: string) {
  const exact: Record<string,string> = {
    'Agreement across independent AF3 predictions is unknown because only one prediction was provided.':'モデルが1件だけのため、独立したAF3予測間の一致は確認できません。',
    'Reproducibility across independently sampled structures remains unknown.':'独立した予測実行で得られた構造間の一致は確認できません。',
    'Cross-model structural agreement is unknown for the excluded predictions.':'比較から除外されたモデルについて、構造の一致は評価できません。',
    'The supplied ensemble does not determine which structural arrangement, if any, best represents the system.':'どの配置が実際の分子系を代表するかは、このモデル群だけでは判断できません。',
    'Measurements that depend on missing inputs remain unknown.':'不足しているデータが必要な項目は評価できません。',
    'Difference from the loaded ensemble does not establish that an outlier is incorrect.':'多数派と配置が異なることだけでは、そのモデルが誤っているとは判断できません。',
    'A local uncertainty metric does not by itself establish that the surrounding interface or fold is incorrect.':'この指標だけでは、周囲の界面や構造が誤っているとは判断できません。',
    'A result below the current Finding thresholds is not evidence that no meaningful structural feature exists.':'優先表示の判定基準を満たさないことは、意味のある構造的特徴がないことを示すものではありません。',
    'Whole-complex geometry differs more than the local interface.':'複合体全体の配置は、局所的な界面よりもモデル間で大きく異なります。',
    'The local contact map remains more consistent than the global arrangement.':'局所的な接触パターンは、全体の配置よりもよく一致しています。',
    'Interface confidence and cross-model geometry are evaluated separately.':'界面の信頼度と、モデル間の配置の一致を分けて評価しています。',
    'No experimental validation data was provided to this analysis.':'この解析には、実験による検証のデータが含まれていません。',
    'Heavy-atom contact maps are compared against the deterministic consensus reference.':'解析ルールで選んだ基準モデルと重原子の接触パターンを比較しています。',
    'PAE describes uncertainty in relative placement, not experimental interaction.':'PAEは相対配置の不確かさを表します。実験による相互作用の根拠ではありません。',
    'ipTM is contextual confidence evidence and does not establish binding.':'ipTMは予測信頼度の参考情報です。結合を確定する値ではありません。',
    'Interface RMSD is measured across the declared interface residues after structural alignment.':'指定した基準で構造を重ね合わせた後、対象の界面残基でRMSDを計算します。界面だけの追加の重ね合わせは行いません。',
    'Not every contact-comparable prediction reproduces the consensus interface.':'接触を比較できるモデルの一部は、基準の界面の接触パターンと一致しません。',
    'At least two independent contact maps are required for interface reproducibility.':'界面の一致を評価するには、異なる座標セットで少なくとも2つの非空の接触マップが必要です。',
    'At least two independent predictions are required for reproducibility analysis.':'モデル間の一致を調べるには、異なる座標を持つ比較可能なモデルが少なくとも2件必要です。',
    'Repeated coordinates cannot provide independent structural reproducibility evidence.':'同一座標の繰り返しは、構造の一致を独立に支持する根拠にはなりません。',
    'A dominant group must contain more than half of the structurally comparable predictions.':'最大の構造群には、構造を比較できるモデルの過半数（50%超）が含まれる必要があります。',
    'An outlier can retain a similar local interface despite global disagreement.':'全体の配置が多数派と異なっていても、局所的な界面は類似している場合があります。',
    'The uncertain region overlaps the residue scope of an interface observed in the supplied predictions.':'この領域は、読み込んだモデルの界面に含まれる残基の範囲と重なっています。',
    'pLDDT describes local coordinate confidence, not whether the whole chain or interface is correctly placed.':'pLDDTは局所構造の予測信頼度であり、鎖全体や界面の配置の正しさを示す指標ではありません。',
    'PAE describes uncertainty in relative residue placement; high relative-placement uncertainty can coexist with locally confident residues.':'PAEは残基間の相対配置の不確かさを表します。局所的な予測信頼度が高くても、相対配置には不確かさが残る場合があります。',
    'Fallback: mean displacement from the reference after backbone alignment across distinct coordinate predictions. Not molecular dynamics.':'主鎖を重ね合わせた後の、基準モデルからの平均変位を代替指標として使います。分子運動の測定ではありません。',
  };
  if (exact[value]) return exact[value];
  const pae = value.match(/^PAE was not available in (\d+) of (\d+) supplied predictions; geometry evidence remains separate\.$/);
  if (pae) return `${pae[2]}モデル中${pae[1]}モデルにはPAEがありません。座標による比較とは分けて評価します。`;
  if (value.startsWith('RMS distance to the ensemble mean after alignment by ')) {
    const anchor = value.match(/alignment by (.+?);/)?.[1] ?? '';
    return `${localizeAnalysisReason(anchor, 'ja')}で重ね合わせた後の、モデル群の平均位置からのRMS距離を領域内で平均しています。分子運動の測定ではありません。`;
  }
  return localizeAnalysisReason(value, 'ja');
}
function localizeEvidence(item: FindingEvidenceItem, f: Finding): FindingEvidenceItem {
  let label = labels[item.kind] ?? item.label;
  let detail = details[item.kind] ?? item.detail;
  let displayValue = ({ 'Not provided': 'データなし', Unknown: '不明', Unavailable: '評価不可', Review: '要確認' } as Record<string,string>)[item.displayValue] ?? item.displayValue;
  if (item.kind === 'ensemble_scope') detail = boundary(f);
  if (item.kind === 'structural_comparability' || item.kind === 'prediction_outlier') detail = localizeAnalysisReason(item.detail, 'ja');
  const confidence = item.detail.match(/^(Interface PAE|ipTM) is (within|outside) the confidence context threshold \((≤|≥) ([\d.]+)( Å)?\)\.$/);
  if (confidence) detail = `${confidence[1] === 'ipTM' ? 'ipTM' : '界面PAE'}は参考基準（${confidence[3]} ${confidence[4]}${confidence[5] ?? ''}）${confidence[2] === 'within' ? '内' : '外'}です。${detail}`;
  if (item.kind === 'input_notice') detail = localizeNotice(item.detail, 'ja');
  if (item.kind === 'interface_consensus_count') {
    const [matching, total] = item.displayValue.split('/');
    detail = f.type === 'confidence_geometry_conflict'
      ? `比較可能な${total}モデル中${matching}モデルで、接触一致率の判定基準を満たしています。一致の判定には、比較可能なモデルの80%以上で同じ傾向が見られることも必要です。接触がないと評価されたモデルも分母に含めます。`
      : `接触を比較できる${total}モデル中${matching}モデルが、接触一致率の判定基準を満たしています。`;
  }
  if (item.kind === 'provided_pae_availability') displayValue = item.displayValue.split(' ')[0];
  if (item.kind === 'prediction_outlier') {
    label = item.label.replace(/ differs from the consensus$/, '');
    displayValue = item.displayValue.replace(/ global RMSD$/, '（全体RMSD）');
  }
  if (item.kind.startsWith('local_')) {
    const value = item.displayValue.split(' · ')[0];
    const n = Number.parseFloat(value);
    if (item.kind === 'local_disagreement') {
      label = item.methodId.includes('disagreement') && item.label === 'Prediction variability' ? 'モデル間の位置のばらつき' : '基準モデルからの平均変位';
      displayValue = `${value}・${n >= 3 ? '差が大きい' : n >= 1.5 ? '差がやや大きい' : '差が小さい'}`;
    } else if (item.kind === 'local_plddt') displayValue = `${value}・${n < 50 ? '非常に低い' : n < 70 ? '低い' : '高い'}`;
    else if (item.kind === 'local_pae') displayValue = `${value}・${n >= 15 ? '不確かさが大きい' : n >= 8 ? '不確かさがやや大きい' : '不確かさが小さい'}`;
  }
  if (item.kind === 'local_disagreement') {
    const anchor = item.detail.match(/alignment by (.+?);/);
    detail = anchor ? `${localizeAnalysisReason(anchor[1], 'ja')}で重ね合わせた後の、モデル群の平均位置からのRMS距離を領域内で平均しています。分子運動の測定ではありません。` : detail;
  }
  const overlap = item.detail.match(/^Median contact overlap is (\d+)%\./);
  if (overlap) detail = `接触一致率の中央値は${overlap[1]}%です。` + detail;
  // Retain canonical detail for auditability when a specialized template adds context.
  if (details[item.kind] && item.detail && !confidence && !overlap && !['prediction_outlier','structural_comparability'].includes(item.kind)) {
    const translated = findingDetail(item.detail);
    if (translated && !detail.includes(translated)) detail = translated.startsWith('解析条件に関する補足（原文）：') ? detail + '\n' + translated : translated;
  }
  return { ...item, label, detail, displayValue };
}
function wording(f: Finding) {
  const pair = f.subject.chainIds.join('–');
  const range = f.subject.residueRanges[0];
  const region = range ? `鎖${range.chainId}の残基${range.start}–${range.end}` : 'この領域';
  const subject = f.type === 'analysis_quality' ? '読み込んだモデル群'
    : f.type === 'prediction_outlier' ? `${f.subject.predictionIds.length}件のモデル`
    : f.type === 'local_uncertainty' ? region : `鎖${pair}間の界面`;
  if (f.type === 'analysis_quality') {
    const count = f.assessability.totalPredictionCount;
    return { subject, ...({
      single: { claim: '1件のモデルだけでは、モデル間の一致を評価できません。', summary: 'このモデルの局所構造と信頼度指標は確認できます。モデル間の比較には、別のモデルが必要です。' },
      repeated: { claim: '読み込んだモデルの座標が同一のため、モデル間の一致を評価できません。', summary: `${count}件のモデルを読み込みましたが、異なる座標セットは${f.assessability.independentCoordinateSetCount}つだけです。` },
      blocked: { claim: '読み込んだモデルを、共通する構造の範囲で比較できません。', summary: '対応する残基や重ね合わせに必要な情報を確認してください。比較できないモデルは、一致・不一致のどちらにも数えていません。' },
      noMajority: { claim: '過半数に共通する配置は見つかりませんでした。', summary: 'モデル対ごとの計算値は確認できますが、現在の判定基準では共通する配置を一つに絞れません。' },
      partial: { claim: '入力データの不足や制約により、一部の項目を評価できません。', summary: localizeNotice(f.counterEvidence.find(e => e.kind === 'input_notice')?.detail ?? '', 'ja') },
      empty: { claim: '現在の判定基準では、優先表示する構造的特徴は見つかりませんでした。', summary: '読み込んだモデルの計算値は、引き続き確認できます。' },
    })[qualityVariant(f)] };
  }
  if (f.type === 'interface_reproducibility') {
    const ratio = [...f.supportingEvidence, ...f.counterEvidence].find(e => e.kind === 'interface_consensus_count')?.displayValue;
    const [matching, total] = ratio?.split('/') ?? [String(f.assessability.evaluatedPredictionCount), String(f.assessability.totalPredictionCount)];
    // Legacy sessions lack display metadata; only their explicit no-contact statement is recognized.
    const absent = f.presentation?.interfaceContactState === 'absent' || (!f.presentation && f.claim.startsWith('No heavy-atom contacts were observed'));
    return { subject,
      claim: f.status === 'supported' ? `比較可能な${total}モデル中${matching}モデルで、鎖${pair}間の界面に類似した接触パターンが見られます。`
        : f.status === 'mixed' ? `鎖${pair}間の接触パターンは、一部のモデルで異なります。`
        : absent ? `基準モデルの鎖${pair}間には重原子の接触が見られず、モデル間の一致は評価できません。` : `鎖${pair}間の界面について、モデル間の一致を評価するデータが不足しています。`,
      summary: f.status === 'supported' ? '異なる座標セットで、類似した局所的な接触が見られます。乱数シードや予測実行の独立性は確認できません。'
        : f.status === 'mixed' ? '局所的な界面を支持する計算結果がある一方で、モデル間の比較や信頼度指標には一致しない点があります。'
        : absent ? '基準モデルには接触がありません。接触を比較する判定には、異なる座標セットに少なくとも2つの非空の接触マップが必要です。接触がないモデルも接触の割合の分母に含みます。個々の信頼度指標は別に確認できます。' : '異なる座標セットで比較できる接触マップが十分にありません。個々のモデルの信頼度指標は別に確認できます。' };
  }
  if (f.type === 'prediction_outlier') return { subject, claim: `${f.subject.predictionIds.length}件のモデルは、過半数を占めるモデル群と配置が異なります。`, summary: '読み込んだモデル群の中で配置が異なることを示しています。そのモデルが誤っているという判定ではありません。' };
  if (f.type === 'local_global_disagreement') return { subject, claim: `鎖${pair}間の局所的な界面は、複合体全体の配置よりもモデル間でよく一致しています。`, summary: '局所的な接触と複合体全体の配置を分けて確認すると、一致している範囲と異なる範囲を区別できます。' };
  if (f.type === 'local_uncertainty') {
    const displacement = f.supportingEvidence.some(e => e.kind === 'local_disagreement');
    const pae = f.supportingEvidence.some(e => e.kind === 'local_pae');
    return { subject, claim: displacement ? `${region}は、モデル間で配置が異なります。` : pae ? `${region}では、相対配置の不確かさが示されています。` : `${region}では、局所構造の予測信頼度が低くなっています。`, summary: f.supportingEvidence.some(e => e.kind === 'uncertainty_interface_overlap') ? 'この領域は界面と重なっています。接触部の構造とPAEを併せて確認してください。' : 'この領域の指標を確認し、局所構造の信頼度と相対配置の不確かさを分けて検討してください。' };
  }
  const confidenceSupports = f.supportingEvidence.some(e => e.kind === 'interface_pae' || e.kind === 'interface_iptm');
  return { subject, claim: `鎖${pair}間の界面では、信頼度指標とモデル間の接触の一致に違いがあります。`, summary: confidenceSupports ? '界面の信頼度指標は良好ですが、接触パターンはモデル間で一貫していません。' : 'モデル間で接触パターンは一致していますが、信頼度指標は同じ程度には支持していません。' };
}
export function localizeFinding(finding: Finding, locale: AppLocale): Finding {
  if (locale === 'en') return finding;
  const text = wording(finding);
  const reasons: Record<FindingType,string> = { analysis_quality: '他の所見を解釈する前に、入力データと比較できる範囲を確認するためです。', interface_reproducibility: 'モデル間で界面の接触が一致するかを確認するためです。', local_global_disagreement: '局所的な界面と複合体全体で、一致の程度が異なるためです。', prediction_outlier: '多数派と配置が異なるモデルを確認するためです。', local_uncertainty: 'この領域の指標が構造の解釈に影響する可能性があるためです。', confidence_geometry_conflict: '信頼度指標とモデル間の接触の一致が異なり、解釈に影響する可能性があるためです。' };
  return { ...finding, subject: { ...finding.subject, label: text.subject }, claim: text.claim, summary: text.summary, priority: { ...finding.priority, reason: reasons[finding.type] }, supportingEvidence: finding.supportingEvidence.map(e => localizeEvidence(e, finding)), counterEvidence: finding.counterEvidence.map(e => localizeEvidence(e, finding)), unknowns: finding.unknowns.map(e => localizeEvidence(e, finding)) };
}
export function localizeFindingStatus(status: FindingStatus, locale: AppLocale) {
  const labels = { supported: ['Supported','この所見を支持する計算結果あり'], mixed: ['Mixed evidence','根拠は一部不一致'], quality_warning: ['Quality warning','データ上の注意点'], insufficient_data: ['Insufficient data','データ不足'] };
  return labels[status][locale === 'ja' ? 1 : 0];
}
export function localizeFindingType(type: FindingType, locale: AppLocale) {
  const labels = { analysis_quality: ['Analysis quality','解析データの確認'], interface_reproducibility: ['Interface reproducibility','モデル間の界面の一致'], local_global_disagreement: ['Local–global disagreement','局所と全体での一致の違い'], prediction_outlier: ['Prediction outlier','多数派と異なる配置'], local_uncertainty: ['Local uncertainty','領域ごとの不確かさ'], confidence_geometry_conflict: ['Confidence–geometry conflict','信頼度と接触の一致の違い'] };
  return labels[type][locale === 'ja' ? 1 : 0];
}

/** Display older, automatically attached calculation records without rewriting their history. */
export function localizeRecordedFindingText(text: string, locale: AppLocale) {
  if (locale === 'en') return text;
  const match = text.match(/^([^:\n]+): ([^\n]*)\n([\s\S]*)$/);
  if (!match) return text;
  const kinds: Record<string,string> = {
    'Experimental validation':'provided_experimental_validation','Interpretation boundary':'ensemble_scope',
    'Comparable predictions':'prediction_count','Distinct coordinate predictions':'independent_coordinate_sets',
    'Structurally comparable predictions':'structural_comparability','Predictions in the largest structural group':'dominant_cluster_size',
    'Input limitation':'input_notice','Predictions reproducing the interface':'interface_consensus_count','Predictions reproducing contacts':'interface_consensus_count',
    'Median contact overlap':'contact_jaccard','Median interface PAE':'interface_pae','Median ipTM':'interface_iptm',
    'Predictions outside interface consensus':'interface_nonconsensus_count','Contact-comparable predictions':'interface_assessability',
    'PAE availability':'provided_pae_availability','Median interface RMSD':'interface_rmsd','Median global RMSD':'global_rmsd',
    'Local interface remains similar':'outlier_local_agreement','Interface overlap':'uncertainty_interface_overlap',
    'Mean pLDDT':'local_plddt','Internal PAE':'local_pae','Prediction variability':'local_disagreement',
  };
  const kind = kinds[match[1]];
  if (!kind) return text;
  const count = match[3].match(/^(\d+) of (\d+) contact-comparable predictions meet the versioned contact-overlap rule\.$/);
  const detail = kind === 'input_notice' ? localizeNotice(match[3],'ja') : count ? `接触を比較できる${count[2]}モデル中${count[1]}モデルが、接触一致率の判定基準を満たしています。` : findingDetail(match[3]);
  const value = ({'Not provided':'データなし',Unknown:'不明',Unavailable:'評価不可',Review:'要確認'} as Record<string,string>)[match[2]] ?? match[2];
  return `${labels[kind] ?? match[1]}：${value}\n${detail}`;
}
