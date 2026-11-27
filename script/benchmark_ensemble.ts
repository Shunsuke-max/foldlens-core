import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { cpus, totalmem } from 'node:os';
import { Worker } from 'node:worker_threads';
import { parseEntries } from '../src/lib/af3Parser';
import { ensembleWorkerInput } from '../src/lib/ensembleWorkerClient';
import { buildEnsembleAnalysis } from '../src/lib/ensembleAnalysis';
import { createTeachingSample } from '../src/lib/teachingSamples';
import type { AlignmentAnchor } from '../src/types/ensemble';

const [source, mode = 'sync', output = '/private/tmp/foldlens-ensemble-benchmark.json'] = process.argv.slice(2);
if (!source || !['sync','worker'].includes(mode)) throw new Error('Usage: npm run benchmark:ensemble -- <extracted-af3-folder|--synthetic> <sync|worker> <report.json>');
const hash=createHash('sha256');let inputBytes=0;
function readEntries(root: string, folder=root): Array<{path:string;text:string}> {
  return readdirSync(folder,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
    if(entry.isSymbolicLink()||entry.name.startsWith('.')||['templates','msas','node_modules'].includes(entry.name))return [];
    const path=resolve(folder,entry.name);if(entry.isDirectory())return readEntries(root,path);
    if(!/\.(cif|mmcif|json|csv)$/i.test(entry.name))return [];
    const buffer=readFileSync(path);inputBytes+=buffer.length;
    if(inputBytes>256*1024*1024)throw new Error('Input exceeds 256 MiB.');
    const name=relative(root,path);hash.update(name);hash.update('\0');hash.update(buffer);hash.update('\0');
    return [{path:name,text:buffer.toString('utf8')}];
  });
}
const started=performance.now();
const result=source==='--synthetic'?createTeachingSample('disagreement'):parseEntries(readEntries(resolve(source)),'Local ensemble performance case');
const parseMs=performance.now()-started;
const chainIds=result.chains.filter(c=>c.kind!=='ligand').map(c=>c.id);
const pair=chainIds.length>=2?[chainIds[0],chainIds[1]] as [string,string]:undefined;
const scenarios=[{referenceId:result.predictions[0].id,anchor:{kind:'global'} as AlignmentAnchor},{referenceId:result.predictions[0].id,anchor:{kind:'chain',chainId:chainIds[0]} as AlignmentAnchor},{referenceId:result.predictions.at(-1)!.id,anchor:{kind:'global'} as AlignmentAnchor}];
const samples=[];
let nodeWorker: Worker | undefined;
for(let repeat=0;repeat<3;repeat++)for(const scenario of scenarios){
  let last=performance.now(),maxTimerGapMs=0,ticks=0;
  const timer=setInterval(()=>{const now=performance.now();maxTimerGapMs=Math.max(maxTimerGapMs,now-last);last=now;ticks++;},5);
  await new Promise(r=>setTimeout(r,10));
  const before=performance.now();let computeMs:number;let contactCount:number;
  if(mode==='sync'){
    const analysis=buildEnsembleAnalysis(result,result.predictions.find(p=>p.id===scenario.referenceId)!,scenario.anchor,pair);
    computeMs=performance.now()-before;contactCount=analysis.contacts.length;
  }else{
    const value=await new Promise<{computeMs:number;contactCount:number}>((resolveValue,reject)=>{
      nodeWorker ??= new Worker(`require('tsx/cjs'); const {parentPort,workerData}=require('node:worker_threads'); const {performance}=require('node:perf_hooks'); const {buildEnsembleAnalysis}=require(workerData.modulePath); parentPort.on('message',conditions=>{const t=performance.now();const d={...workerData,...conditions};const analysis=buildEnsembleAnalysis(d.result,d.result.predictions.find(p=>p.id===d.referenceId),d.anchor,d.pair);parentPort.postMessage({computeMs:performance.now()-t,contactCount:analysis.contacts.length,analysis});});`,{eval:true,workerData:{result:ensembleWorkerInput(result),modulePath:resolve('src/lib/ensembleAnalysis.ts')}});
      nodeWorker.once('message',message=>{nodeWorker!.removeListener('error',reject);resolveValue(message);});nodeWorker.once('error',reject);nodeWorker.postMessage({...scenario,pair});
    });computeMs=value.computeMs;contactCount=value.contactCount;
  }
  const roundTripMs=performance.now()-before;
  await new Promise(r=>setTimeout(r,10));clearInterval(timer);
  samples.push({repeat,...scenario,computeMs:+computeMs.toFixed(2),roundTripMs:+roundTripMs.toFixed(2),maxTimerGapMs:+maxTimerGapMs.toFixed(2),ticks,contactCount});
}
await nodeWorker?.terminate();
const report={kind:source==='--synthetic'?'synthetic-smoke-only':'local-af3-ensemble-benchmark',mode,inputSha256:source==='--synthetic'?null:hash.digest('hex'),inputBytes,predictionCount:result.predictions.length,chainCount:chainIds.length,referenceTokenCount:result.predictions[0].confidence?.tokenResidues?.length,parseMs:+parseMs.toFixed(2),peakProcessRssMiB:+(process.resourceUsage().maxRSS/1024).toFixed(2),environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:cpus()[0]?.model,totalMemoryGiB:Math.round(totalmem()/1024**3)},limitations:'Node timing; worker mode includes initial thread startup, TS loader, initial input clone and each result transfer, not browser rendering. RSS is process-wide high-water mark including parsing and workers. Worker input excludes confidence arrays unused by geometry. Both modes retain parser caches; worker mode reuses the idle thread as the app does. Cancellation is tested separately. 5 ms timer gaps measure event-loop responsiveness, not frame rate.',samples};
writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
