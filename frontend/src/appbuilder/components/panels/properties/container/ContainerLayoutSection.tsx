import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, SegmentedControl } from '../../../props';
import { ColumnMiniGrid } from '../../../props/placement/ColumnMiniGrid';
import { columnCount, regionSplit } from '../../../canvas/layoutEditing';
import { PercentColumnsEditor } from './PercentColumnsEditor';
import { ContainerSectionProps, numberOrUndefined } from './containerTypes';
import { layoutSummary } from './containerSummaries';
import { isFreeGrid } from '../../../../freegrid/model';

const clampInt = (text: string, min: number, max: number, fallback: number) => {
  const parsed = parseInt(text, 10);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};

/**
 * How the container lays out its widgets: the layout type, then the settings
 * of that type - columns (count, gap, widths, flow, regions), full width
 * (percent columns) or the free grid (columns, minimum width).
 */
export const ContainerLayoutSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const type = container.layoutType || 'absolute-grid';
  const count = columnCount(container.columnCount);
  const free = isFreeGrid(container);

  return (
    <PropSection
      id="container.layout"
      defaultOpen
      icon={<LayoutGrid />}
      title={t('properties.panel.layout', { defaultValue: 'Layout' })}
      summary={layoutSummary(container, t as any)}
    >
      <SegmentedControl
        label={t('editor.containerLayoutType', { defaultValue: 'Container layout type' })}
        value={type}
        onChange={layoutType => update({ layoutType })}
        options={[
          {
            value: 'absolute-grid',
            label: free ? t('freeGrid.layoutName', { defaultValue: 'Free grid' }) : t('editor.absoluteGrid', { defaultValue: 'Absolute grid' })
          },
          { value: 'full-width', label: t('editor.fullWidth', { defaultValue: 'Full width' }) },
          { value: 'columns', label: t('editor.columnsLayout', { defaultValue: 'Columns' }) }
        ]}
        hint={
          type === 'absolute-grid' && free
            ? t('freeGrid.layoutHelp', { defaultValue: 'Tiles on 24 columns: drag them, resize them at the corner, neighbours make room' })
            : type === 'absolute-grid'
              ? t('editor.absoluteGridHelp', { defaultValue: 'Components can be positioned freely (ideal for content view tables)' })
              : type === 'full-width'
                ? t('editor.fullWidthHelp', { defaultValue: 'Components use the full width and stack vertically (ideal for AG Grid tables)' })
                : t('editor.columnsLayoutHelp', {
                    defaultValue: 'Equal columns with a fixed gap; components stack inside their column and never need pixel positions'
                  })
        }
      />

      {type === 'columns' && (
        <>
          <ColumnMiniGrid
            count={count}
            start={0}
            span={container.columnFlow === 'regions' && count > 1 ? regionSplit(container, count) : count}
            split={container.columnFlow === 'regions' && count > 1 ? regionSplit(container, count) : undefined}
          />
          <PropRow cols={3}>
            <PropField label={t('editor.columnCount', { defaultValue: 'Columns' })}>
              <input
                type="number"
                min={1}
                max={12}
                value={container.columnCount ?? 3}
                onChange={event => update({ columnCount: clampInt(event.target.value, 1, 12, 3) })}
              />
            </PropField>
            <PropField label={t('props.container.gap', { defaultValue: 'Gap' })} unit="px">
              <input
                type="number"
                min={0}
                max={48}
                value={container.columnGap ?? 12}
                onChange={event => update({ columnGap: clampInt(event.target.value, 0, 48, 12) })}
              />
            </PropField>
            <PropField
              label={t('editor.minColumnWidth', { defaultValue: 'Min. width' })}
              unit="px"
              hint={t('editor.minColumnWidthHelp', { defaultValue: 'Below this width the columns stack instead of squeezing' })}
            >
              <input
                type="number"
                min={40}
                max={800}
                step={20}
                value={container.minColumnWidth ?? 320}
                onChange={event => update({ minColumnWidth: clampInt(event.target.value, 40, 800, 320) })}
              />
            </PropField>
          </PropRow>
          <PropRow>
            <PropField label={t('props.container.stackGap', { defaultValue: 'Gap between stacked tiles' })} unit="px">
              <input
                type="number"
                min={0}
                max={48}
                value={container.stackGap ?? ''}
                onChange={event => update({ stackGap: numberOrUndefined(event.target.value) })}
              />
            </PropField>
            <PropField label={t('props.container.columnWidthsRelative', { defaultValue: 'Column widths (relative)' })}>
              <input
                type="text"
                value={container.columnWidths || ''}
                placeholder="2,1,4,1.3"
                onChange={event => update({ columnWidths: event.target.value.trim() || undefined })}
              />
            </PropField>
          </PropRow>
          <PropField label={t('workbench.columnFlow', { defaultValue: 'Column flow' })}>
            <select value={container.columnFlow || 'stacks'} onChange={event => update({ columnFlow: event.target.value as 'stacks' | 'rows' | 'regions' })}>
              <option value="stacks">{t('workbench.columnStacks', { defaultValue: 'Independent stacks' })}</option>
              <option value="rows">{t('workbench.columnRows', { defaultValue: 'Aligned rows and context rail' })}</option>
              <option value="regions">{t('workbench.columnRegions', { defaultValue: 'Independent primary and context regions' })}</option>
            </select>
          </PropField>
          {container.columnFlow === 'regions' && (
            <PropField label={t('workbench.contextColumn', { defaultValue: 'Context starts at column (zero-based)' })}>
              <input
                type="number"
                min={1}
                max={11}
                value={container.contextColumn ?? 8}
                onChange={event => update({ contextColumn: Math.min(11, Math.max(1, Number(event.target.value) || 1)) })}
              />
            </PropField>
          )}
        </>
      )}

      {type === 'full-width' && <PercentColumnsEditor container={container} update={update} />}

      {type === 'absolute-grid' && !free && (
        <PropRow>
          <PropField label={t('editor.gridColumnsFree', { defaultValue: 'Columns (0 = free placement)' })}>
            <input
              type="number"
              min={0}
              max={6}
              value={container.gridColumns ?? 0}
              onChange={event => update({ gridColumns: Math.max(0, Math.min(6, parseInt(event.target.value, 10) || 0)) || undefined })}
            />
          </PropField>
          <PropField
            label={t('props.container.minColumnWidth', { defaultValue: 'Min column width' })}
            unit="px"
            hint={t('properties.columnsHint', {
              defaultValue: 'Components snap to equal columns and take the column width. Below the minimum width the columns stack vertically.'
            })}
          >
            <input
              type="number"
              min={120}
              value={container.minColumnWidth ?? 320}
              onChange={event => update({ minColumnWidth: Math.max(120, parseInt(event.target.value, 10) || 320) })}
            />
          </PropField>
        </PropRow>
      )}
    </PropSection>
  );
};
