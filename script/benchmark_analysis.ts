import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseEntries } from '../src/lib/af3Parser';
import { buildAutomaticAnalysis } from '../src/lib/automaticAnalysis';
import { createTeachingSample } from '../src/lib/teachingSamples';

const source = process.argv[2];
if (!source) throw new Error('Pass an extracted AF3 folder or --synthetic, followed by an optional output JSON path.');
const started = performance.now();
let inputBytes = 0;
function entries(root: string, folder = root): Array<{path: string; text: string}> {
  return readdirSync(folder, {withFileTypes:true}).flatMap(entry => {
    if (entry.isSymbolicLink() || entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    const path = resolve(folder, entry.name);
    if (entry.isDirectory()) return entries(root, path);
    if (!/\.(cif|mmcif|json|csv)$/i.test(entry.name)) return [];
    inputBytes += statSync(path).size;
    if (inputBytes > 256 * 1024 * 1024) throw new Error('Input exceeds the product 256 MiB limit.');
    return [{path: relative(root,path), text:readFileSync(path,'utf8')}];
  });
}
const result = source === '--synthetic' ? createTeachingSample('disagreement') : parseEntries(entries(resolve(source)), 'Local performance case');
const parsed = performance.now();
const analysis = buildAutomaticAnalysis(result);
const finished = performance.now();
const report = {
  kind: source === '--synthetic' ? 'synthetic-smoke-only' : 'local-af3-benchmark',
  limitation: 'Node pipeline timing; browser rendering and worker transfer costs are excluded. Synthetic cases cannot establish real-data performance.',
  nodeVersion: process.version, platform: process.platform, arch: process.arch,
  predictionCount: result.predictions.length, chainCount: result.chains.length, inputBytes,
  parseMs: +(parsed-started).toFixed(2), analysisMs: +(finished-parsed).toFixed(2),
  peakProcessRssMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(2),
  findingCount: analysis.run.findings.length,
};
const output = resolve(process.argv[3] ?? '/private/tmp/foldlens-performance.json');
writeFileSync(output, JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
console.log(`Report: ${output}`);
