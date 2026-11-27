# FoldLens Core

[![CI](https://github.com/Shunsuke-max/foldlens-core/actions/workflows/ci.yml/badge.svg)](https://github.com/Shunsuke-max/foldlens-core/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0969da)](https://shunsuke-max.github.io/foldlens-portfolio/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

English | [日本語](./README.md)

**FoldLens Core** extracts the open-source scientific and AI engineering backbone of **FoldLens (v0.2.8)**—its deterministic AlphaFold 3 structural ensemble engine, 6-tool grounded AI research agent, corpus calibration/benchmark scripts, and automated Vitest test suite—cleanly decoupled from commercial auth, billing, and desktop distribution layers.

> **Repository map**
> - **Interactive browser demo & real AF3 case studies** → [`foldlens-portfolio`](https://github.com/Shunsuke-max/foldlens-portfolio) ([Launch live demo](https://shunsuke-max.github.io/foldlens-portfolio/))
> - **Core engine, grounded agent & tests (this repo)** → `foldlens-core`
> - **Full application (auth, Stripe billing, Electron packaging)** → maintained in a private repository (live code walkthrough available during interviews)

---

## 30-Second Reviewer Guide

### For AI Engineering Reviewers (Agent Control, Type Safety & Grounding)
1. **[`server/predictionAnalysis.ts`](./server/predictionAnalysis.ts)** — Bounded 4-step Action–Observation research agent using OpenAI Responses API + Zod 4 structured outputs. Rounded metrics, evidence cards, and viewer actions are materialized deterministically on the server rather than trusted to free-form model text, with strict scope boundaries rejecting clinical/in-vivo claims.
2. **[`server/analysisTools.ts`](./server/analysisTools.ts)** — Six strict, read-only deterministic tools exposed to the agent (overall confidence, chain-pair interface, uncertain regions, PAE selection, cross-model metric comparison, and distinct-coordinate contact consistency).
3. **[`src/lib/analysisSchema.ts`](./src/lib/analysisSchema.ts)** — Strict Zod 4 request/response and tool contracts.
4. **[`server/predictionAnalysis.test.ts`](./server/predictionAnalysis.test.ts), [`server/analysisTools.test.ts`](./server/analysisTools.test.ts) & [`src/lib/duplicateCoordinateGate.test.ts`](./src/lib/duplicateCoordinateGate.test.ts)** — Contract tests for agent tool loops, offline fallback, scope/overclaim guardrails, and duplicate-coordinate gate boundaries.

### For Data Science Reviewers (Structural Comparison, Uncertainty & Calibration)
1. **[`src/lib/ensembleAnalysis.ts`](./src/lib/ensembleAnalysis.ts)** — Kabsch alignment, pairwise global & interface RMSD matrices, medoid selection, structural clustering, and per-residue positional variability.
2. **[`src/lib/interfaceContacts.ts`](./src/lib/interfaceContacts.ts)** — Deterministic 5 Å heavy-atom contact extraction, cross-model contact persistence, contact Jaccard similarity, and duplicate-coordinate gating.
3. **[`src/lib/findings.ts`](./src/lib/findings.ts) & [`src/lib/findingCalibration.ts`](./src/lib/findingCalibration.ts)** — Finding-first synthesis separating Primary Finding, Supporting Evidence, Counter-Evidence, and Unknowns, plus threshold calibration utilities.
4. **[`script/calibrate_af3_corpus.ts`](./script/calibrate_af3_corpus.ts) & [`script/benchmark_ensemble.ts`](./script/benchmark_ensemble.ts)** — Corpus calibration and ensemble performance benchmark scripts.

---

## Architecture

```text
AlphaFold 3 outputs (ZIP / CIF / JSON)
  │
  ▼  Deterministic local engine (raw CIF, coordinates, and sequences stay local)
src/lib/af3Parser.ts           ZIP / CIF / confidence JSON parsing and matching
src/lib/interfaceContacts.ts   5 Å heavy-atom contacts, Jaccard overlap, duplicate-coordinate gate
src/lib/ensembleAnalysis.ts    Kabsch superposition, RMSD matrices, clustering, variability
src/lib/findings.ts            Primary Finding, Supporting / Counter-Evidence, and Unknowns
src/lib/agentDataset.ts        Compact schema-bounded AgentAnalysisDataset projection
  │
  ▼  Grounded AI research agent (capped at 4 Action → Observation steps)
server/analysisTools.ts        6 strict read-only deterministic analysis tools
server/predictionAnalysis.ts   Responses API loop, Zod 4 validation, deterministic offline fallback
server/inputConditionsFallback.ts  Specific fallback handling for incomplete provider outputs
  │
  ▼  Calibration, benchmarks & terminology standards
script/calibrate_af3_corpus.ts AF3 corpus threshold calibration CLI
script/benchmark_*.ts          Analysis and ensemble runtime benchmarks
docs/japanese-copy-glossary.md Scientific terminology & UX writing standard
```

---

## Quick Verification

Requirements: Node.js `20.19+` or `22.12+`

```bash
npm ci
npm run verify
```

`npm run verify` runs strict TypeScript type checking (`tsc --noEmit`) and the fully offline Vitest suite (**20 test files, 145 tests**, no API key required).

### Offline Benchmarks

```bash
# Synthetic analysis pipeline benchmark
npm run benchmark:analysis -- --synthetic

# Ensemble alignment & contact-persistence benchmark
npm run benchmark:ensemble -- --synthetic sync /tmp/foldlens-ensemble-bench.json
```

### AF3 Corpus Calibration

Run threshold calibration against a local manifest of AlphaFold 3 output folders (see [`validation/af3-corpus/README.md`](./validation/af3-corpus/README.md)):

```bash
npm run calibrate:findings -- path/to/manifest.json
```

---

## Design Principles & Scientific Boundaries

- **Local-first data boundary**: Raw CIF files, atomic coordinates, and sequences are processed deterministically in the engine; only schema-bounded derived facts are passed to the AI agent.
- **Explicit separation of confidence and experimental truth**: pLDDT, PAE, ipTM, and predicted contact recurrence are never presented as experimental binding proof or molecular dynamics.
- **Duplicate-coordinate gating**: Identical coordinate predictions are detected and prevented from inflating cross-model reproducibility metrics.
- **Language as a software quality attribute**: Domain terminology and threshold phrasing follow [`docs/japanese-copy-glossary.md`](./docs/japanese-copy-glossary.md).

---

## License

MIT License. See [`LICENSE`](./LICENSE) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
