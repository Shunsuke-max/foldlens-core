import type { EnsembleAnalysisFacts } from '../types/ensemble';

export function ensembleComparisonText(facts: EnsembleAnalysisFacts, language: 'en' | 'ja') {
  const anchor = facts.alignmentAnchor.kind === 'global' ? 'Whole structure' : facts.alignmentAnchor.kind === 'chain' ? `Chain ${facts.alignmentAnchor.chainId}` : `Captured selection (${facts.alignmentAnchor.residueCount} residues)`;
  const value = (n: number | null) => n === null ? 'N/A' : `${n.toFixed(2)} Å`;
  const contact = facts.strongestContactPersistence[0];
  const example = contact ? `${contact.chainA}:${contact.residueA}–${contact.chainB}:${contact.residueB}: ${contact.observedCount}/${contact.assessableModelCount}` : '';
  return language === 'ja'
    ? `${anchor}で${facts.assessablePredictionCount}/${facts.predictionCount}モデルを整列しました。基準とのRMSD中央値はAnchor ${value(facts.medianAnchorRmsd)}、Global ${value(facts.medianGlobalRmsd)}、Interface ${value(facts.medianInterfaceRmsd)}です。${example ? `接触の例（評価可能モデル中）：${example}。` : ''}予測間の一致や不一致を表す値で、分子の動態や実験的な結合を証明しません。`
    : `Aligned ${facts.assessablePredictionCount}/${facts.predictionCount} predictions by ${anchor}. Median RMSD to the reference: anchor ${value(facts.medianAnchorRmsd)}, global ${value(facts.medianGlobalRmsd)}, interface ${value(facts.medianInterfaceRmsd)}.${example ? ` Example contact observed among assessable predictions: ${example}.` : ''} These describe sample agreement or disagreement, not molecular dynamics or experimental binding.`;
}
