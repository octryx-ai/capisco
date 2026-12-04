import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, ToggleField } from '../../../../../components/props';
import type { ColumnConfig } from '../../../shared/types';
import { BadgeFields, ColorScaleFields, DEFAULT_COLOR_STOPS, ProgressFields } from './ColorScaleFields';
import type { ColumnContext } from './columnContext';
import { MappingListFields, MappingListsState, ValueMappingsFields } from './ValueMappingsFields';

/**
 * How the cell is drawn: the renderer type and its own settings (value
 * mapping, progress bar, colour scale, badge, mapping list), plus the date
 * filter limits for date columns.
 */
export const RendererFields: React.FC<{ ctx: ColumnContext; lists: MappingListsState }> = ({ ctx, lists }) => {
  const { t } = useTranslation();
  const { config, update, columnType } = ctx;
  const renderer = config.useCustomRenderer || '';
  const changeRenderer = (next: string) => {
    const updates: Partial<ColumnConfig> = { useCustomRenderer: next };
    if (next === 'colorScale' && (!config.colorStops || config.colorStops.length === 0)) updates.colorStops = DEFAULT_COLOR_STOPS;
    update(updates);
  };
  return (
    <div className="apb-grid-block">
      <h4 className="apb-grid-block__title">{t('props.renderer.sectionWithFilter', { defaultValue: 'Custom cell display and filter' })}</h4>
      <PropField label={t('props.renderer.type', { defaultValue: 'Renderer type' })}>
        <select value={renderer} onChange={e => changeRenderer(e.target.value)}>
          <option value="">{t('props.renderer.typeDefault', { defaultValue: 'Default' })}</option>
          <option value="mapping">{t('props.renderer.typeValueMapping', { defaultValue: 'Value mapping' })}</option>
          <option value="flag">{t('props.renderer.typeCountryFlag', { defaultValue: 'Country flag' })}</option>
          <option value="progress">{t('props.renderer.typeProgress', { defaultValue: 'Progress bar' })}</option>
          <option value="badge">{t('props.renderer.typeBadge', { defaultValue: 'Badge/tag' })}</option>
          <option value="button">{t('props.renderer.typeButton', { defaultValue: 'Button' })}</option>
          <option value="icon">{t('props.renderer.typeIcon', { defaultValue: 'Icon' })}</option>
          <option value="colorScale">{t('props.renderer.typeColorScale', { defaultValue: 'Colour scale' })}</option>
          <option value="mapping-list">{t('props.renderer.typeMappingList', { defaultValue: 'Mapping list' })}</option>
          {/* id -> name from the tenant register, with nothing to maintain */}
          <option value="tenant">{t('props.renderer.typeTenant', { defaultValue: 'Tenant (name instead of id)' })}</option>
        </select>
      </PropField>

      {(columnType === 'date' || columnType === 'datetime') && <>
        <ToggleField label={t('props.columns.useDefaultDateFilter', { defaultValue: 'Use the default date filter' })}
          checked={!config.filterOptions || !config.filterOptions.includes('inRange')}
          onChange={checked => update({ filterOptions: checked ? undefined : ['inRange'] })} />
        <PropRow cols={2}>
          <PropField label={t('props.columns.minYear', { defaultValue: 'Min. year' })}>
            <input type="number" value={config.minValidYear || '1900'} onChange={e => update({ minValidYear: e.target.value })} />
          </PropField>
          <PropField label={t('props.columns.maxYear', { defaultValue: 'Max. year' })}>
            <input type="number" value={config.maxValidYear || '2030'} onChange={e => update({ maxValidYear: e.target.value })} />
          </PropField>
        </PropRow>
      </>}

      {renderer === 'mapping' && <ValueMappingsFields ctx={ctx} lists={lists} />}
      {renderer === 'progress' && <ProgressFields ctx={ctx} />}
      {renderer === 'colorScale' && <ColorScaleFields ctx={ctx} />}
      {renderer === 'badge' && <BadgeFields ctx={ctx} />}
      {renderer === 'mapping-list' && <MappingListFields ctx={ctx} lists={lists} />}
    </div>
  );
};
