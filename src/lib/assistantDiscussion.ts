import type { AgentAnalysisDataset, AnalysisFacts, AssistantResponse, EvidenceRef, InterfaceFact } from '../types/analysis';

type Discussion = Pick<AssistantResponse, 'answer' | 'alternative' | 'falsification' | 'nextQuestions'> & { evidenceRefs: EvidenceRef[] };

export function sameInterface(pair: Pick<InterfaceFact, 'chainA' | 'chainB'>, other: Pick<InterfaceFact, 'chainA' | 'chainB'>) {
  return pair.chainA === other.chainA && pair.chainB === other.chainB
    || pair.chainA === other.chainB && pair.chainB === other.chainA;
}

export function topStructuralRegion(facts: AnalysisFacts) {
  return [...facts.domains]
    .filter(domain => domain.meanPlddt !== null || domain.meanInternalPae !== null)
    .sort((left, right) => (left.meanPlddt ?? 100) - (right.meanPlddt ?? 100)
      || (right.meanInternalPae ?? 0) - (left.meanInternalPae ?? 0))[0];
}

/** Describe observed patterns, not an all-or-nothing verdict on biological truth. */
export function buildConfidenceDiscussion(facts: AnalysisFacts, language: 'en' | 'ja', dataset?: AgentAnalysisDataset): Discussion {
  const ja = language === 'ja';
  const text = (japanese: string, english: string) => ja ? japanese : english;
  const pair = facts.primaryInterface;
  const sentences: string[] = [];
  const evidenceRefs: EvidenceRef[] = [];
  const questions: string[] = [];
  let alternative: string;
  let falsification: string;

  if (pair) {
    const label = `${pair.chainA}–${pair.chainB}`;
    const active = dataset?.predictions.find(item => item.predictionId === facts.predictionId);
    const contacts = active?.interfaces.find(item => sameInterface(pair, item));
    const consensus = dataset?.consensusInterfaces.find(item => sameInterface(pair, item));
    const iptm = pair.iptm;
    const pae = pair.paeMedian;
    if (iptm !== null) {
      evidenceRefs.push('primary_interface_iptm');
      const score = iptm.toFixed(2);
      sentences.push(iptm >= 0.8
        ? text(`${label}界面のipTMは${score}で、予測内の鎖間配置を支持しています。`, `The ${label} interface ipTM is ${score}, supporting the predicted inter-chain placement.`)
        : iptm >= 0.6
          ? text(`${label}界面のipTMは${score}です。配置の候補として検討できますが、PAEと接触の一致を併せて確認する段階です。`, `The ${label} interface ipTM is ${score}. Treat this as a placement candidate to examine alongside PAE and contact agreement.`)
          : text(`${label}界面のipTMは${score}で、鎖間配置の予測信頼度は低めです。検討の焦点は、接触部の配置まで不確かかどうかです。`, `The ${label} interface ipTM is ${score}, indicating low confidence in inter-chain placement. The useful question is whether uncertainty also affects the contacting region.`));
    }
    if (pae !== null) {
      evidenceRefs.push('primary_interface_pae');
      const value = pae.toFixed(1);
      sentences.push(text(`${label}全体の双方向PAE中央値は${value} Åです。`, `The reciprocal median PAE across ${label} is ${value} Å.`));
      if (iptm === null) sentences.push(pae <= 5
        ? text('PAEからは、この予測内の相対配置を検討する根拠が得られます。', 'PAE provides a basis for examining relative placement within this prediction.')
        : text('接触部のPAEを鎖全体の値と比較すると、配置の不確かさが局所的か広範囲かを検討できます。', 'Comparing contact-region PAE with this whole-chain value can show whether placement uncertainty is local or widespread.'));
      if (iptm !== null && iptm >= 0.8 && pae > 10) {
        sentences.push(text('ipTMとPAEの示す確からしさが食い違うため、鎖全体の配置と接触部を分けて検討しましょう。', 'ipTM and PAE give conflicting confidence signals; examine whole-chain placement separately from the contacting region.'));
      } else if (iptm !== null && iptm < 0.6 && pae <= 5) {
        sentences.push(text('低いipTMだけで候補を棄却せず、このPAEパターンと接触部の対応を確認する価値があります。', 'Rather than discard the candidate from ipTM alone, examine how this PAE pattern maps to the contacting region.'));
      }
    } else if (pair.paeMin !== null) {
      evidenceRefs.push('primary_interface_pae');
      sentences.push(text(`最小PAEは${pair.paeMin.toFixed(1)} Åですが、これは最良の局所値です。この鎖ペアのPAE分布が評価できないため、${label}全体の配置誤差は未評価です。`, `Minimum PAE is ${pair.paeMin.toFixed(1)} Å, the best local value. Without an assessable PAE distribution for this pair, placement uncertainty across ${label} remains unevaluated.`));
    }
    if (contacts?.contactCount != null) {
      evidenceRefs.push('primary_interface_contacts');
      sentences.push(contacts.contactCount > 0
        ? text(`読み込んだ座標では${contacts.contactCount}組の残基接触があり、検討する接触候補を特定できます。`, `The loaded coordinates contain ${contacts.contactCount} contacting residue pairs, identifying a concrete contact candidate to examine.`)
        : text('読み込んだ座標には、現在の接触判定基準で鎖間の残基接触がありません。スコアと実際の鎖間配置を照合してください。', 'No inter-chain residue contacts meet the current geometric criterion in the loaded coordinates. Check the scores against the actual chain placement.'));
    }
    if (iptm === null) sentences.push(text(`${label}の界面別ipTMは未取得です。低スコアとしては扱いません。`, `Pair-specific ipTM for ${label} is unavailable; it is not a low score.`));
    if (pae === null && pair.paeMin === null) sentences.push(text(`${label}を評価するPAEも未取得です。`, `PAE for assessing ${label} is also unavailable.`));
    if (consensus?.reproducibilityAssessable && consensus.similarContactCount !== null && consensus.contactComparableCount > 1) {
      evidenceRefs.push('primary_interface_consensus');
      sentences.push(text(`比較可能な座標モデル${consensus.contactComparableCount}件中${consensus.similarContactCount}件で接触パターンが類似しています。予測間の一致として評価できます。`, `Contact patterns are similar in ${consensus.similarContactCount}/${consensus.contactComparableCount} comparable coordinate models, providing evidence about agreement across predictions.`));
      questions.push(text(`${label}の接触パターンはモデル間でどのように違いますか？`, `How do ${label} contact patterns differ across predictions?`));
    }
    const low = facts.lowConfidenceRegions[0];
    if (low && [pair.chainA, pair.chainB].includes(low.chainId) && evidenceRefs.length < 4) {
      evidenceRefs.push('lowest_confidence_region');
      sentences.push(text(`鎖${low.chainId}の局所構造では${low.start}–${low.end}の平均pLDDTが${Math.round(low.meanPlddt)}です。界面の接触部に対応するかを確認して解釈しましょう。`, `For local structure in chain ${low.chainId}, ${low.start}–${low.end} has mean pLDDT ${Math.round(low.meanPlddt)}. Check whether this region belongs to the contacting interface before interpreting its relevance.`));
    }
    alternative = iptm !== null && iptm >= 0.8 && pae !== null && pae > 10
      ? text('接触部だけは妥当でも、接触に関わらない領域の配置が不確かで、鎖全体のPAEを押し上げている可能性があります。接触部のPAEで区別できます。', 'The contacting region could be plausible while uncertain non-contacting regions raise whole-chain PAE. Contact-region PAE can distinguish this explanation.')
      : text('鎖全体の配置と接触部の配置は同じ確からしさとは限りません。接触部のPAE・局所pLDDTを調べると、局所構造の不確かさと鎖間配置の不確かさを区別できます。', 'Whole-chain and contact-region placement can have different confidence. Contact-region PAE and local pLDDT distinguish local structural uncertainty from inter-chain placement uncertainty.');
    falsification = text(`同じ${label}接触部を別の座標モデルで比較し、接触残基と局所PAEが保たれるか確認してください。接触が入れ替わる場合は配置候補の評価を下げ、保たれる場合は予測内の一貫性を支持します。`, `Compare the same ${label} contacting region in other coordinate models. Changing contacting residues or local PAE would weaken the placement candidate; preservation would support consistency within the predictions.`);
    if (iptm === null && pae === null && contacts?.contactCount == null) {
      falsification = text(`${facts.predictionLabel}と同じ予測のconfidences.jsonとsummary_confidences.jsonを読み込み、${label}のPAEと界面別ipTMを確認すると、未評価の状態から配置候補の評価に進めます。`, `Load confidences.json and summary_confidences.json from the same prediction as ${facts.predictionLabel} to assess ${label} PAE and pair-specific ipTM, moving from unavailable evidence to a placement assessment.`);
    }
    if (iptm === null || pae === null) questions.push(text(`${label}の評価に不足しているファイルと、現在使える根拠は何ですか？`, `Which files are missing for ${label}, and what evidence is available now?`));
    if (pae !== null) questions.push(text(`${label}界面の接触部と鎖全体のPAEをどう分けて評価できますか？`, `How can I assess PAE for the ${label} contacting region separately from the whole chains?`));
    questions.push(text(`この${label}界面の解釈に対する別の説明はありますか？`, `What is an alternative explanation for this ${label} interface interpretation?`));
  } else {
    if (facts.ptm !== null) {
      evidenceRefs.push('overall_ptm');
      sentences.push(text(`${facts.predictionLabel}のpTMは${facts.ptm.toFixed(2)}で、モデル全体の構造についての予測信頼度を表します。`, `${facts.predictionLabel} has pTM ${facts.ptm.toFixed(2)}, describing global structural confidence.`));
    }
    if (facts.iptm !== null) {
      evidenceRefs.push('overall_iptm');
      sentences.push(text(`全体ipTMは${facts.iptm.toFixed(2)}です。界面別の値ではないため、特定の鎖ペアには割り当てません。`, `Overall ipTM is ${facts.iptm.toFixed(2)}. This is not a pair-specific measurement and cannot be assigned to a particular chain pair.`));
    }
    const low = facts.lowConfidenceRegions[0];
    if (low) {
      evidenceRefs.push('lowest_confidence_region');
      sentences.push(text(`${low.chainId} ${low.start}–${low.end}の平均pLDDTは${Math.round(low.meanPlddt)}で、局所構造を優先して確認する領域です。`, `${low.chainId} ${low.start}–${low.end} has mean pLDDT ${Math.round(low.meanPlddt)} and is a priority for local structural inspection.`));
      questions.push(text(`${low.chainId} ${low.start}–${low.end}の低い局所信頼度はどう解釈できますか？`, `How should I interpret the low local confidence in ${low.chainId} ${low.start}–${low.end}?`));
    } else {
      const domain = topStructuralRegion(facts);
      if (domain?.meanPlddt != null && facts.chainRanges.some(range => range.chainId === domain.chainId && range.start <= domain.end && range.end >= domain.start)) {
        evidenceRefs.push('top_structural_region_plddt');
        sentences.push(text(`${domain.label}の平均pLDDTは${Math.round(domain.meanPlddt)}です。これは局所構造の根拠で、領域間の相対配置はPAEで別に確認できます。`, `${domain.label} has mean pLDDT ${Math.round(domain.meanPlddt)}, evidence about local structure. Relative placement between regions can be assessed separately with PAE.`));
      }
    }
    if (!sentences.length) sentences.push(text(`${facts.predictionLabel}には評価に使えるpTM・界面別指標・局所pLDDTがありません。構造ファイルと同じ予測のconfidences.json、summary_confidences.jsonを読み込むと、局所構造と鎖間配置を分けて検討できます。`, `${facts.predictionLabel} has no assessable pTM, pair-specific confidence, or local pLDDT evidence. Load confidences.json and summary_confidences.json from the same prediction as the structure to assess local structure and inter-chain placement separately.`));
    alternative = text('全体指標だけでは、局所構造と領域間の配置のどちらが不確かかは区別できません。領域ごとのpLDDTとPAEを照合して切り分けましょう。', 'Global scores alone do not distinguish local structural uncertainty from uncertain placement between regions. Compare region-specific pLDDT and PAE to separate them.');
    falsification = text('同じ領域のpLDDT・PAEと、別モデルでの配置の一致を確認すると、この全体評価を領域ごとの評価に更新できます。', 'pLDDT and PAE for the same regions, together with placement agreement in other models, can refine this global assessment into region-specific conclusions.');
    questions.push(text('最も不確実な領域はどこですか？', 'Which region is most uncertain?'));
  }
  return { answer: sentences.join(' '), alternative, falsification, nextQuestions: questions.slice(0, 3), evidenceRefs: evidenceRefs.slice(0, 4) };
}
