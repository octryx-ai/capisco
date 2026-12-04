import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../../../types';
import { columnBounds, columnCount, regionSplit } from '../../canvas/layoutEditing';
import { flowHeightBounds } from '../../canvas/flowSizing';
import { PropGroup, PropRow } from '../PropRow';
import { PropField } from '../PropField';
import { ToggleField } from '../ToggleField';
import { ColumnMiniGrid } from './ColumnMiniGrid';
import { RegionSplitControl } from './RegionSplitControl';

type Update = (updates: Partial<ContainerComponent>) => void;

export interface PlacementFieldProps {
  component: ContainerComponent;
  parent?: Container;
  update: Update;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
}

/** A small field of the 4-up placement row: short visible label, full accessible name. */
const Cell: React.FC<{ label: string; name: string; children: React.ReactElement }> = ({ label, name, children }) => {
  const id = useId();
  return (
    <div className="apb-prop-field" data-prop-field>
      <label htmlFor={id} className="apb-prop-field__label" data-prop-label>
        {label}
      </label>
      {React.cloneElement(children, { id, 'aria-label': name })}
    </div>
  );
};

/**
 * "Position & size": where the widget sits in its parent and how tall it is, shown as a mini grid of the parent's columns.
 * Writes exactly the properties the old placement block wrote (column*, flowHeight / gridHeight, autoWidth, region split).
 */
export function PlacementField({ component, parent, update, onUpdateContainer }: PlacementFieldProps) {
  const { t } = useTranslation();
  if (!parent) return null;
  const layout = parent.layoutType || 'absolute-grid';
  const count = columnCount(parent.columnCount);
  const split = regionSplit(parent, count);
  const regional = layout === 'columns' && parent.columnFlow === 'regions' && count > 1;
  const flowLayout = layout === 'columns' || layout === 'full-width';
  const heightBounds = flowHeightBounds(component);
  const fixedHeight = component.flowHeight ?? (layout === 'columns' ? component.gridHeight : undefined);
  const itemIndex = Math.max(
    0,
    parent.components.findIndex(item => item.id === component.id)
  );
  const bounds = columnBounds(parent, component.column === undefined && !regional ? { ...component, column: itemIndex % count } : component);
  const span = Math.min(bounds.maxSpan, Math.max(1, Math.floor(component.columnSpan ?? 1)));
  const onPosition = (start: number) => {
    const next = columnBounds(parent, { ...component, column: start });
    update({ column: next.start, columnSpan: Math.min(next.maxSpan, Math.max(1, Math.floor(component.columnSpan ?? 1))) });
  };
  const heightOnly = (flowHeight: number | undefined) => update({ flowHeight, ...(layout === 'columns' ? { gridHeight: undefined } : {}) });
  const inContext = bounds.start >= split;

  return (
    <PropGroup title={t('properties.shared.placement', { defaultValue: 'Position & size' })}>
      {layout === 'full-width' ? (
        <p className="apb-prop-note">
          {t('properties.shared.fullWidthSizing', { defaultValue: 'Full container width. Configure the height below or drag the bottom-right handle.' })}
        </p>
      ) : layout === 'columns' ? (
        <>
          {regional ? (
            <>
              <ColumnMiniGrid count={count} start={inContext ? split : 0} span={inContext ? count - split : split} split={split} />
              <PropField label={t('properties.shared.region', { defaultValue: 'Area' })}>
                <select
                  value={inContext ? 'context' : 'primary'}
                  onChange={event => {
                    const context = event.target.value === 'context';
                    update({ column: context ? split : 0, columnSpan: context ? count - split : split });
                  }}
                >
                  <option value="primary">{t('properties.shared.primary', { defaultValue: 'Main area' })}</option>
                  <option value="context">{t('properties.shared.context', { defaultValue: 'Context area' })}</option>
                </select>
              </PropField>
              <RegionSplitControl parent={parent} componentId={component.id} onUpdateContainer={onUpdateContainer} />
            </>
          ) : (
            <>
              <ColumnMiniGrid count={count} start={bounds.start} span={span} onPick={onPosition} />
              <PropRow cols={4}>
                <Cell
                  label={t('properties.panel.placementColumn', { defaultValue: 'Column' })}
                  name={t('properties.shared.startColumn', { defaultValue: 'Start column' })}
                >
                  <select value={bounds.start} onChange={event => onPosition(Number(event.target.value))}>
                    {Array.from({ length: count }, (_, index) => (
                      <option key={index} value={index}>
                        {index + 1}
                      </option>
                    ))}
                  </select>
                </Cell>
                <Cell
                  label={t('properties.panel.placementWidth', { defaultValue: 'Width' })}
                  name={t('properties.shared.span', { defaultValue: 'Width in columns' })}
                >
                  <select value={span} onChange={event => update({ columnSpan: Number(event.target.value) })}>
                    {Array.from({ length: bounds.maxSpan }, (_, index) => (
                      <option key={index} value={index + 1}>
                        {index + 1}
                      </option>
                    ))}
                  </select>
                </Cell>
                {parent.columnFlow === 'rows' && (
                  <>
                    <Cell label={t('properties.shared.row', { defaultValue: 'Row' })} name={t('properties.shared.row', { defaultValue: 'Row' })}>
                      <input
                        type="number"
                        min={1}
                        max={101}
                        value={Math.min(100, Math.max(0, Math.floor(component.columnRow ?? itemIndex))) + 1}
                        onChange={event => {
                          const value = Number(event.target.value);
                          if (event.target.value !== '' && Number.isFinite(value)) update({ columnRow: Math.min(100, Math.max(0, Math.floor(value) - 1)) });
                        }}
                      />
                    </Cell>
                    <Cell
                      label={t('properties.panel.placementHeight', { defaultValue: 'Height' })}
                      name={t('properties.shared.rowSpan', { defaultValue: 'Height in rows' })}
                    >
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={Math.min(100, Math.max(1, Math.floor(component.columnRowSpan ?? 1)))}
                        onChange={event => {
                          const value = Number(event.target.value);
                          if (event.target.value !== '' && Number.isFinite(value)) update({ columnRowSpan: Math.min(100, Math.max(1, Math.floor(value))) });
                        }}
                      />
                    </Cell>
                  </>
                )}
              </PropRow>
            </>
          )}
        </>
      ) : (
        <ToggleField
          label={t('properties.autoWidth', { defaultValue: 'Auto width (resize with container)' })}
          hint={t('properties.autoWidthHint', { defaultValue: 'Off = the component keeps its fixed pixel width regardless of the container width.' })}
          checked={component.properties?.autoWidth !== false}
          onChange={checked => update({ properties: { ...component.properties, autoWidth: checked } })}
        />
      )}
      {/* One column while only the mode is shown; mode and pixels side by side once fixed. */}
      {flowLayout && (
        <PropRow cols={fixedHeight !== undefined ? 2 : 1}>
          <PropField label={t('properties.shared.heightMode', { defaultValue: 'Component height' })}>
            <select
              value={fixedHeight ? 'fixed' : 'auto'}
              onChange={event => {
                if (event.target.value === 'auto') heightOnly(undefined);
                else heightOnly(Math.min(heightBounds.max, Math.max(heightBounds.min, fixedHeight ?? 320)));
              }}
            >
              <option value="auto">{t('properties.shared.heightAuto', { defaultValue: 'Automatic (widget settings)' })}</option>
              <option value="fixed">{t('properties.shared.heightFixed', { defaultValue: 'Fixed height' })}</option>
            </select>
          </PropField>
          {fixedHeight !== undefined && (
            <PropField label={t('properties.shared.heightPixels', { defaultValue: 'Content height (px)' })}>
              <input
                type="number"
                min={heightBounds.min}
                max={heightBounds.max}
                value={fixedHeight}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (event.target.value !== '' && Number.isFinite(next)) heightOnly(Math.min(heightBounds.max, Math.max(heightBounds.min, Math.round(next))));
                }}
              />
            </PropField>
          )}
        </PropRow>
      )}
    </PropGroup>
  );
}
