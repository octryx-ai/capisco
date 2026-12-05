import type { Container } from '../../../../types';
import { columnCount } from '../../../canvas/layoutEditing';
import type { TFunc } from '../../../../../utils/translateFunction';


/** "Columns · 3 × 12 px" / "Full width · 2 columns" / "Absolute grid · 4 columns" for the collapsed Layout card. */
export function layoutSummary(container: Container, t: TFunc): string {
  const type = container.layoutType || 'absolute-grid';
  if (type === 'columns') {
    return [
      t('editor.columnsLayout', { defaultValue: 'Columns' }),
      t('props.container.summaryColumns', {
        defaultValue: '{{count}} × {{gap}} px',
        count: columnCount(container.columnCount),
        gap: container.columnGap ?? 12
      }),
      container.columnFlow && container.columnFlow !== 'stacks' ? container.columnFlow : ''
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (type === 'full-width') return [t('editor.fullWidth', { defaultValue: 'Full width' }), container.layout].filter(Boolean).join(' · ');
  if (container.freeGrid) return t('freeGrid.layoutName', { defaultValue: 'Free grid' });
  return [
    t('editor.absoluteGrid', { defaultValue: 'Absolute grid' }),
    container.gridColumns ? t('props.container.summaryGridColumns', { defaultValue: '{{count}} columns', count: container.gridColumns }) : ''
  ]
    .filter(Boolean)
    .join(' · ');
}
