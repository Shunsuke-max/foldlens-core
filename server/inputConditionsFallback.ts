import { buildEvidenceCatalog } from '../src/lib/analysis';
import type { AgentAnalysisDataset, AnalysisFacts, AssistantResponse } from '../src/types/analysis';
import type { InputConditions } from '../src/lib/af3InputEvidence';

type Msa = InputConditions['entries'][number]['entities'][number]['unpairedMsa'];
function msaText(msa: Msa, ja: boolean) {
  if (msa.state === 'available') return ja ? `${msa.sequenceCount}配列、重複除外${msa.uniqueSequenceCount}配列` : `${msa.sequenceCount} sequences, ${msa.uniqueSequenceCount} unique`;
  if (msa.state === 'empty') return ja ? '入力は空（0配列）' : 'explicitly empty (0 sequences)';
  return ({ absent: ja ? '記載なし（不明）' : 'unspecified (unknown)', missing: ja ? '参照先未読込' : 'reference not loaded', invalid: ja ? '形式未対応' : 'unsupported format' } as Record<string,string>)[msa.state];
}

/** A failed provider answer must still address the inspected input, not an unrelated interface. */
export function inputConditionsFallback(question: string, locale: 'ja'|'en', facts: AnalysisFacts, dataset?: AgentAnalysisDataset): AssistantResponse | undefined {
  if (!/\bMSA\b|unpairedMsa|pairedMsa|テンプレート|\btemplates?\b|共有結合|修飾|入力JSON|input conditions|covalent|modifications?/i.test(question)) return undefined;
  const ja=locale==='ja', catalog=buildEvidenceCatalog(facts,dataset), input=dataset?.inputConditions;
  const chains=[...question.matchAll(/\bchain\s+([A-Za-z0-9]{1,12})\b|([A-Za-z0-9]{1,12})\s*鎖/gi)].map(match=>match[1]??match[2]);
  const candidates=(input?.entries??[]).flatMap(entry=>entry.entities.filter(entity=>!chains.length||entity.chainIds.some(chain=>chains.includes(chain))).map(entity=>({entry,entity})));
  const rows=candidates.slice(0,2).map(({entity})=>{
    const template=entity.templateCount===null ? (ja?'記載なし（不明）':'unspecified (unknown)') : ja ? `${entity.templateCount}件、対応位置${entity.templateMappedQueryResidueCount}、参照先未読込${entity.missingTemplateFileCount}件` : `${entity.templateCount}, ${entity.templateMappedQueryResidueCount} mapped query positions, ${entity.missingTemplateFileCount} unloaded references`;
    return `${entity.label.slice(0,55)}: unpaired MSA ${msaText(entity.unpairedMsa,ja)}; paired MSA ${msaText(entity.pairedMsa,ja)}; ${ja?'テンプレート':'templates'} ${template}; ${ja?'修飾宣言':'declared modifications'} ${entity.modificationCount}。`;
  });
  const records=[...new Set(candidates.slice(0,2).map(item=>item.entry))];
  const bonds=records.map((entry,index)=>ja ? `入力${index+1}の共有結合宣言は${entry.bondedAtomPairCount===null?'記載なし（不明）':`${entry.bondedAtomPairCount}組`}です。` : `Input ${index+1} declares ${entry.bondedAtomPairCount===null?'an unspecified number of':entry.bondedAtomPairCount} covalent bond pairs.`);
  const missing=ja ? '対象に対応する入力条件を読み込んだデータから確認できません。MSAやテンプレートが使われなかったという意味ではありません。' : 'Imported data does not provide matching input conditions. This does not establish that the pipeline used no MSA or templates.';
  const scope=ja ? '配列数はNeffや進化的に独立な根拠の量ではありません。対応位置・修飾・結合は入力の記載で、テンプレート品質や実際の原子配置は未検証です。' : 'Counts do not measure Neff or evolutionary independence. Template mappings, modifications and bonds describe declarations; template quality and atom geometry remain unverified.';
  const refs=input?.entries.length?['input_conditions','dataset_coverage']:['dataset_coverage'];
  return {kind:'confidence_analysis',answer:rows.length?[...rows,...bonds,candidates.length>2?(ja?`対象${candidates.length}件中2件の記載を示しています。`:`Showing 2 of ${candidates.length} matching entities.`):'',scope].filter(Boolean).join('\n'):missing,
    evidence:refs.flatMap(ref=>catalog.get(ref)?[catalog.get(ref)!]:[]),
    alternative:ja?'MSAの重複や未読込参照があるため、入力の件数から構造予測を強く支持するとは判断できません。':'Duplicate sequences or unloaded references can reduce assessable information; input counts alone do not establish strong structural support.',
    falsification:ja?'参照先のMSA・テンプレートを読み込み、対応鎖と配列、テンプレート座標を照合すると、入力の記載と利用可能な根拠の差を確認できます。':'Import referenced MSA/template files and check chain/sequence correspondence and template coordinates to assess the difference between declared and available evidence.',
    nextQuestions:[ja?'未読込のMSA・テンプレート参照を確認しますか？':'Which MSA/template references remain unavailable?'],
    caveats:[ja?'入力条件の記載に基づく説明です。':'This describes imported input conditions.',scope]};
}
