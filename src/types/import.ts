import type { AF3Result, FoldLensSession } from './af3';
import type { FindingRun } from './findings';
import type { AutomaticAnalysis } from '../lib/automaticAnalysis';

export type ImportMode = 'all' | 'top';

export type ImportStage =
  | 'inspecting'
  | 'reading'
  | 'examining'
  | 'awaiting-choice'
  | 'extracting'
  | 'parsing'
  | 'validating'
  | 'analyzing'
  | 'saving';

export type ImportProgress = {
  stage: ImportStage;
  title: string;
  detail?: string;
  completed?: number;
  total?: number;
  cancellable: boolean;
};

export type ImportManifest = {
  sourceName: string;
  compressedBytes: number;
  relevantExpandedBytes: number;
  topModelBytes: number;
  entryCount: number;
  relevantEntryCount: number;
  estimatedPredictionCount: number;
  canOpenAll: boolean;
  canOpenTop: boolean;
  requiresChoice: boolean;
};

export type ImportWorkerResult = {
  result: AF3Result;
  session?: FoldLensSession;
  findingRun?: FindingRun;
  automaticAnalysis?: AutomaticAnalysis;
};

export function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB'];
  let size = value / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && size >= 1024; index += 1) {
    size /= 1024;
    unit = units[index];
  }
  return `${size >= 10 ? size.toFixed(0) : size.toFixed(1)} ${unit}`;
}
