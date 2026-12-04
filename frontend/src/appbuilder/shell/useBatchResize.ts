import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../types';
import type { ComponentUpdate, SelectedComponentEntry } from './selectedComponents';
import { columnSpanUpdates, distributeColumnUpdates } from './columnSpanLayout';

/** Alignment availability and the batch height/span actions for a multi-selection inside one container. */
export const useBatchResize = (
  containers: Container[],
  selectedComponents: SelectedComponentEntry[],
  applyUpdates: (changes: ComponentUpdate[]) => void
) => {
  const { t } = useTranslation();
  const selectionContainerIds = Array.from(new Set(selectedComponents.map(selection => selection.containerId)));
  const canAlignSelection = selectedComponents.length > 1 && selectionContainerIds.length === 1;
  const alignmentDisabledReason = selectedComponents.length > 1 && selectionContainerIds.length > 1
    ? t('editor.selectSeveralInOneContainer', {
        defaultValue: 'Please select several components inside the same container.'
      })
    : undefined;

  const batchResize = useMemo(() => {
    if (!canAlignSelection) return null;
    const cid = selectionContainerIds[0];
    const parent = containers.find(c => c.id === cid);
    if (!parent) return null;
    const comps = selectedComponents
      .map(sel => parent.components.find(c => c.id === sel.component.id))
      .filter((c): c is ContainerComponent => Boolean(c));
    if (comps.length < 2) return null;
    const heights = new Set(comps.map(c => c.flowHeight ?? c.gridHeight ?? ''));
    const spans = new Set(comps.map(c => c.columnSpan ?? ''));
    const colCount = Math.max(1, Math.min(12, parent.columnCount ?? 12));
    return {
      layoutType: parent.layoutType || 'columns',
      columnCount: colCount,
      currentHeight: heights.size === 1 && typeof [...heights][0] === 'number' ? ([...heights][0] as number) : '' as const,
      currentSpan: spans.size === 1 && typeof [...spans][0] === 'number' ? ([...spans][0] as number) : '' as const,
      onApplyHeight: (height: number | undefined) => {
        applyUpdates(comps.map(c => ({
          componentId: c.id,
          containerId: parent.id,
          updates: parent.layoutType === 'columns' || parent.layoutType === 'full-width'
            ? { flowHeight: height, gridHeight: undefined }
            : { gridHeight: height, flowHeight: undefined }
        })));
      },
      onApplySpan: parent.layoutType === 'columns'
        ? (span: number) => applyUpdates(columnSpanUpdates(comps, parent.id, span, colCount))
        : undefined,
      onDistributeColumns: parent.layoutType === 'columns'
        ? () => applyUpdates(distributeColumnUpdates(comps, parent.id, colCount))
        : undefined
    };
  }, [canAlignSelection, selectionContainerIds, containers, selectedComponents, applyUpdates]);

  return { canAlignSelection, alignmentDisabledReason, batchResize };
};
