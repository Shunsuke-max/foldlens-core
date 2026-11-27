import { paeSelectionLabel } from './displayLabels';
import type { AnalysisFacts, AssistantSelectionContext, EvidenceAction } from '../types/analysis';
import { selectionTargetKey } from './structureSelection';

export function captureAssistantContext(facts: AnalysisFacts): AssistantSelectionContext {
  return structuredClone({ selection: facts.selection, structureSelection: facts.structureSelection ?? null });
}

export function assistantContextKey(context: AssistantSelectionContext) {
  return JSON.stringify({
    targets: context.structureSelection?.selection?.targets.map(selectionTargetKey).sort() ?? [],
    matrix: context.selection?.matrixRange ?? null,
  });
}

export function assistantContextAction(context: AssistantSelectionContext): EvidenceAction | undefined {
  if (context.structureSelection?.selection) return {
    type: 'show_structure_selection', structureSelection: context.structureSelection.selection,
    chainIds: [], residueRanges: [], selection: null,
  };
  if (context.selection) return {
    type: 'show_selection', selection: context.selection.matrixRange,
    chainIds: [...new Set(context.selection.residueRanges.map(range => range.chainId))],
    residueRanges: context.selection.residueRanges,
  };
}

export function assistantContextLabel(context: AssistantSelectionContext, locale: 'en' | 'ja' = 'en') {
  if (context.selection && (!context.structureSelection || context.structureSelection.label === context.selection.label)) return paeSelectionLabel(context.selection, locale);
  return context.structureSelection?.label ?? (context.selection ? paeSelectionLabel(context.selection, locale) : undefined);
}
