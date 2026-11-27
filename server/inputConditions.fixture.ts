import { buildAnalysisFacts } from '../src/lib/analysis';
import { buildAgentAnalysisDataset } from '../src/lib/agentDataset';
import { demoResult } from '../src/lib/demo';

export function inputFixture() {
  const content=JSON.stringify({dialect:'alphafold3',modelSeeds:[1],bondedAtomPairs:[[['A',1,'N'],['B',1,'N']]],sequences:[
    {protein:{id:'A',sequence:'AA',unpairedMsa:'>query\nAA\n>duplicate\nAA\n>partial\nA-\n',pairedMsa:'',modifications:[{ptmType:'MSE',ptmPosition:1}],templates:[{mmcifPath:'missing.cif',queryIndices:[0,1],templateIndices:[4,5]}]}},
    {protein:{id:'B',sequence:'AA'}},
  ]});
  const result={...demoResult,artifacts:[{path:'job/input_data.json',kind:'input' as const,bytes:content.length,status:'used' as const,note:'Synthetic input fixture',encoding:'utf8' as const,content}]};
  const prediction=result.predictions[0];
  return {facts:buildAnalysisFacts(result,prediction,null),dataset:buildAgentAnalysisDataset(result,prediction,null)};
}
