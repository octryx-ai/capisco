import type { TFunc } from '../../../../utils/translateFunction';
import type { Container, ContainerComponent } from '../../../types';
import { columnBounds, columnCount, regionSplit } from '../../canvas/layoutEditing';

/** One line for the collapsed "Layout & visibility" header, e.g. "Columns 1–6 · 320 px". */
export function placementSummary(component: ContainerComponent, parent: Container | undefined, t: TFunc): string {
  if (!parent) return '';
  const layout = parent.layoutType || 'absolute-grid';
  const parts: string[] = [];
  if (layout === 'full-width') {
    parts.push(t('properties.panel.summaryFullWidth', { defaultValue: 'Full width' }));
  } else if (layout === 'columns') {
    const count = columnCount(parent.columnCount);
    const split = regionSplit(parent, count);
    if (parent.columnFlow === 'regions' && count > 1) {
      const start = columnBounds(parent, component).start;
      parts.push(start >= split
        ? t('properties.shared.context', { defaultValue: 'Context area' })
        : t('properties.shared.primary', { defaultValue: 'Main area' }));
    } else {
      const itemIndex = Math.max(0, parent.components.findIndex(item => item.id === component.id));
      const bounds = columnBounds(parent, component.column === undefined ? { ...component, column: itemIndex % count } : component);
      const span = Math.min(bounds.maxSpan, Math.max(1, Math.floor(component.columnSpan ?? 1)));
      const from = bounds.start + 1, to = bounds.start + span;
      parts.push(from === to
        ? t('properties.panel.summaryColumn', { defaultValue: 'Column {{from}}', from })
        : t('properties.panel.summaryColumns', { defaultValue: 'Columns {{from}}–{{to}}', from, to }));
      if (parent.columnFlow === 'rows') {
        parts.push(t('properties.panel.summaryRow', { defaultValue: 'Row {{row}}', row: Math.floor(component.columnRow ?? itemIndex) + 1 }));
      }
    }
  } else if (component.properties?.autoWidth === false) {
    parts.push(t('properties.panel.summaryFixedWidth', { defaultValue: 'Fixed width' }));
  }
  const fixedHeight = component.flowHeight ?? (layout === 'columns' ? component.gridHeight : undefined);
  if ((layout === 'columns' || layout === 'full-width') && fixedHeight) parts.push(`${fixedHeight} px`);
  return parts.join(' · ');
}
