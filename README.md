# FoldLens Core

[![CI](https://github.com/Shunsuke-max/foldlens-core/actions/workflows/ci.yml/badge.svg)](https://github.com/Shunsuke-max/foldlens-core/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0969da)](https://shunsuke-max.github.io/foldlens-portfolio/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

[English](./README.en.md) | 日本語

**FoldLens Core** は、AlphaFold 3 の複数モデル予測を比較・検証する **FoldLens（v0.2.8）** から、認証・課金・Desktop 配布などの商用運用層を切り離し、**決定論的な構造解析エンジン・6 ツール構成の根拠付き AI エージェント・キャリブレーション／ベンチマーク基盤・自動テスト**のみを抽出したオープンソースリポジトリです。

> **関連リポジトリの役割分担**
> - **すぐ触れるブラウザデモ・実 AF3 ケーススタディ** → [`foldlens-portfolio`](https://github.com/Shunsuke-max/foldlens-portfolio)（[ライブデモを開く](https://shunsuke-max.github.io/foldlens-portfolio/)）
> - **技術コアのソースコード・テスト（本リポジトリ）** → `foldlens-core`
> - **製品本体（認証・Stripe 課金・Electron 配布）** → 非公開リポジトリで運用（面接時の画面共有によるコード解説に対応）

---

## 30 秒で見るレビュー導線

採用選考・技術レビューでご覧いただきたい主要ファイルです。

### AI エンジニア視点（エージェント制御・型安全・グラウンディング）
1. **[`server/predictionAnalysis.ts`](./server/predictionAnalysis.ts)** — 最大 4 ステップの Action–Observation ループ（OpenAI Responses API + Zod 4 構造化出力）。数値の丸め・根拠カード・ビューア操作は LLM ではなくサーバー側の決定論的ファクトから組み立て、スコープ外の主張（臨床効果・in vivo 結合など）を遮断します。
2. **[`server/analysisTools.ts`](./server/analysisTools.ts)** — LLM に公開する 6 つの読み取り専用・決定論的分析ツール（全体信頼度・鎖間界面・不確かさ領域・PAE 選択範囲・モデル間指標比較・界面接触の一致性）。
3. **[`src/lib/analysisSchema.ts`](./src/lib/analysisSchema.ts)** — リクエスト・レスポンス・ツール契約の厳密な Zod 4 スキーマ。
4. **[`server/predictionAnalysis.test.ts`](./server/predictionAnalysis.test.ts) / [`server/analysisTools.test.ts`](./server/analysisTools.test.ts) / [`src/lib/duplicateCoordinateGate.test.ts`](./src/lib/duplicateCoordinateGate.test.ts)** — エージェントループ、フォールバック、スコープ遮断・過剰主張ブロック、および重複座標ゲート境界条件の契約テスト。

### データサイエンティスト視点（構造比較・不確かさ定量・キャリブレーション）
1. **[`src/lib/ensembleAnalysis.ts`](./src/lib/ensembleAnalysis.ts)** — 複数モデル間の Kabsch 重ね合わせ、全体 RMSD / 界面 RMSD、メドイド選定、構造クラスタリング、残基ごとの位置ばらつき算出。
2. **[`src/lib/interfaceContacts.ts`](./src/lib/interfaceContacts.ts)** — 5 Å 重原子接触の決定論的抽出、モデル間の接触持続率（Contact Persistence）、接触一致率（Jaccard 係数）、同一座標の重複判定（Duplicate Gate）。
3. **[`src/lib/findings.ts`](./src/lib/findings.ts) / [`src/lib/findingCalibration.ts`](./src/lib/findingCalibration.ts)** — 「最初に確認する所見（Primary Finding）」と支持根拠・反証・判断できないこと（Unknown）の自動整理と閾値校正ロジック。
4. **[`script/calibrate_af3_corpus.ts`](./script/calibrate_af3_corpus.ts) / [`script/benchmark_ensemble.ts`](./script/benchmark_ensemble.ts)** — AF3 コーパス校正および処理性能ベンチマークスクリプト。

---

## アーキテクチャ概要

```text
AlphaFold 3 出力 (ZIP / CIF / JSON)
  │
  ▼  決定論的解析層（ローカル完結・座標/配列は外部送信しない）
src/lib/af3Parser.ts           ZIP・CIF・信頼度 JSON の読み込みと自動対応付け
src/lib/interfaceContacts.ts   5 Å 重原子接触の抽出・Jaccard 係数・重複座標ゲート
src/lib/ensembleAnalysis.ts    Kabsch 重ね合わせ・RMSD 行列・クラスタリング・ばらつき定量
src/lib/findings.ts            所見・支持根拠・反証・判断限界（Unknown）の構造化
src/lib/agentDataset.ts        LLM に渡す最小ファクト（AgentAnalysisDataset）の生成
  │
  ▼  根拠付き AI エージェント層（最大 4 ステップ・読み取り専用ツールのみ）
server/analysisTools.ts        6 つの決定論的分析ツール
server/predictionAnalysis.ts   Responses API ループ・Zod 4 検証・決定論的オフラインフォールバック
server/inputConditionsFallback.ts  プロバイダ出力欠損時の入力条件フォールバック
  │
  ▼  評価・校正・品質保証
script/calibrate_af3_corpus.ts AF3 コーパスを用いた所見閾値キャリブレーション
script/benchmark_*.ts          解析パイプラインおよびアンサンブル計算のベンチマーク
docs/japanese-copy-glossary.md 科学的正確性と UX ライティングの用語統一規約
```

---

## ローカル実行・検証手順

要件: Node.js `20.19+` または `22.12+`

```bash
npm ci
npm run verify
```

`npm run verify` は TypeScript の厳密型チェック（`tsc --noEmit`）と、API キー不要・完全オフラインの Vitest 自動テスト（**20 テストファイル・145 テスト**）を実行します。

### オフラインベンチマークの実行

```bash
# 合成データによる解析パイプラインのベンチマーク
npm run benchmark:analysis -- --synthetic

# 複数モデル比較（アンサンブル計算）のベンチマーク
npm run benchmark:ensemble -- --synthetic sync /tmp/foldlens-ensemble-bench.json
```

### AF3 コーパス校正の実行

手元の AlphaFold 3 出力フォルダ群に対して所見ルールを校正できます（手順は [`validation/af3-corpus/README.md`](./validation/af3-corpus/README.md) を参照）。

```bash
npm run calibrate:findings -- path/to/manifest.json
```

---

## 設計上の原則と科学的スコープ

- **生の構造ファイルはローカル完結**：CIF・JSON・原子座標・配列は解析エンジン内で完結し、AI 層へはスキーマ制約された要約ファクトのみを渡します。
- **予測信頼度と実験的検証の厳密な分離**：pLDDT・PAE・ipTM・計算上の接触一致率を「実験的な結合の証明」や「分子運動（MD）」とは表現しません。
- **同一座標の重複に対する防御（Duplicate Gate）**：座標が一致する複数モデルを独立した再現性として誤計上しない仕組みを組み込んでいます。
- **UI・出力文言の一貫性**：科学的正確性と読みやすさを両立するため、[`docs/japanese-copy-glossary.md`](./docs/japanese-copy-glossary.md) に用語と閾値表現の基準を定めています。

---

## ライセンス

MIT License（詳細は [`LICENSE`](./LICENSE) および [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) を参照）。
