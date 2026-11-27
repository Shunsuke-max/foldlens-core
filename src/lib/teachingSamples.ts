import type { AF3Result } from '../types/af3';
export type TeachingScenario = 'stable' | 'disagreement' | 'ambiguous';

/** Deliberately synthetic backbone teaching data, never an AF3 or experimental result. */
export function createTeachingSample(scenario: TeachingScenario, locale: 'en' | 'ja' = 'en'): AF3Result {
  const count = scenario === 'ambiguous' ? 4 : 5;
  const tokens = ['A', 'B'].flatMap(chainId => Array.from({ length: 30 }, (_, i) => ({ tokenIndex: (chainId === 'A' ? 0 : 30) + i, chainId, residueId: String(i + 1), residueNumber: i + 1 })));
  const headers = ['group_PDB','id','type_symbol','label_atom_id','label_comp_id','label_asym_id','label_seq_id','Cartn_x','Cartn_y','Cartn_z','auth_asym_id','auth_seq_id'];
  return {
    jobName: locale === 'ja' ? `学習用サンプル・${({stable:'似た配置',disagreement:'異なる配置を含む',ambiguous:'過半数に共通する配置なし'})[scenario]}` : `Synthetic teaching sample — ${scenario}`, sourceName: `foldlens-synthetic-${scenario}`, isDemo: true,
    chains: [{ id: 'A', label: locale === 'ja' ? '学習用の鎖A' : 'Synthetic chain A', kind: 'protein', color: '#a9d94a' }, { id: 'B', label: locale === 'ja' ? '学習用の鎖B' : 'Synthetic chain B', kind: 'protein', color: '#42bdf5' }],
    predictions: Array.from({ length: count }, (_, model) => {
      const alternate = scenario !== 'stable' && model >= (scenario === 'ambiguous' ? 2 : 3);
      const rows = tokens.flatMap((token, i) => {
        const n = token.residueNumber;
        const x = n * 3.4;
        const y = Math.sin(n * 0.4) * 2 + (token.chainId === 'B' ? alternate ? 35 : 4 : 0);
        const z = Math.cos(n * 0.4) * 2 + Math.sin(n * 0.7) * model * 0.035;
        return [['N', 'N', -1.2, 0], ['CA', 'C', 0, 0], ['C', 'C', 1.2, 0], ['O', 'O', 1.8, 1]].map(([atom, element, dx, dy], atomIndex) =>
          `ATOM ${i * 4 + atomIndex + 1} ${element} ${atom} ALA ${token.chainId} ${n} ${(x + Number(dx)).toFixed(3)} ${(y + Number(dy)).toFixed(3)} ${z.toFixed(3)} ${token.chainId} ${n}`);

      });
      return { id: `synthetic-${scenario}-${model}`, label: locale === 'ja' ? `学習用モデル${model+1}` : `Synthetic model ${model+1}`, path: `${scenario}/model-${model}.cif`,
        cif: ['data_synthetic','loop_',...headers.map(header => `_atom_site.${header}`),...rows,'#'].join('\n'),
        summary: { rankingScore: 0.8 - model * 0.01, ptm: 0.8, iptm: 0.75, chainIds: ['A','B'], chainPairIptm: [[1,0.75],[0.75,1]] },
        confidence: { tokenResidues: tokens, tokenChainIds: tokens.map(token => token.chainId), tokenPlddts: tokens.map(() => 85), pae: tokens.map(a => tokens.map(b => a.chainId === b.chainId ? 2 : 6)) },
      };
    }),
    notices: ['Synthetic teaching data: generated backbone coordinates and illustrative confidence values. Not AF3 predictions, experimental structures, or a validation corpus. Seeds are not available.', `Scenario: ${scenario}. The automatic rules determine the displayed findings; no conclusion is preassigned.`],
  };
}
