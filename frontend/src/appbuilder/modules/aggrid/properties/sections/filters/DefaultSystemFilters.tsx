import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { PropGroup } from '../../../../../components/props';
import { PageTimestampFields } from '../../../components/PageTimestampFields';
import { OWN_TENANT } from '../../../../../utils/filterDefaults';
import { readList } from './filterOperators';
import type { FilterScope } from './FilterEligibility';

const TIME_SHAPES = ['Last', 'Next', 'Now', 'Today', 'Yesterday', 'Tomorrow', 'PageTimestamp'];
const UNITS = ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years'];

/**
 * Filters set automatically when the page opens (e.g. timestamp = last 7
 * days), stored in properties.defaultSystemFilters. A period is stored as
 * {type:'relative', from, to} - the shape the system filter dialog uses; its
 * SQL is computed at runtime (utils/timeExpression), never typed here.
 */
export const DefaultSystemFilters: React.FC<FilterScope & { filterableColumns: string[]; typeOf: (column: string) => string }> = ({
  component,
  containerId,
  onUpdateComponent,
  columnConfigs,
  columnLabel,
  filterableColumns,
  typeOf
}) => {
  const { t } = useTranslation();
  const read = (): any[] => readList(component.properties?.defaultSystemFilters);
  const write = (list: any[]) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, defaultSystemFilters: JSON.stringify(list) } });
  const edit = (index: number, patch: Record<string, unknown>) => {
    const list = read();
    list[index] = { ...list[index], ...patch };
    write(list);
  };
  const entries = read();
  const isTime = (column: string) => ['date', 'datetime', 'timestamp'].includes(typeOf(column));
  const isTenant = (column: string) => columnConfigs[column]?.useCustomRenderer === 'tenant';

  const changeTime = (index: number, side: 'from' | 'to', part: any) => {
    const list = read();
    const value =
      typeof list[index].value === 'object' && list[index].value?.type === 'relative'
        ? list[index].value
        : { type: 'relative', from: { type: 'Last' }, to: { type: 'Now' } };
    list[index] = {
      ...list[index],
      operator: 'between',
      type: typeOf(list[index].column),
      value: { ...value, [side]: { ...value[side], ...part } },
      // Clear the old shape (finished SQL), otherwise it wins at runtime.
      expression: undefined,
      // The label is built from the period at runtime - a stored one goes stale.
      label: undefined
    };
    write(list);
  };

  const timeSide = (index: number, entry: any, side: 'from' | 'to') => {
    const config = typeof entry.value === 'object' && entry.value?.type === 'relative' ? entry.value[side] || {} : {};
    const shape = config.type || (side === 'from' ? 'Last' : 'Now');
    return (
      <div className="apb-grid-inline">
        <span className="apb-grid-inline__label">{t(side === 'from' ? 'filter.from' : 'filter.to', { defaultValue: side === 'from' ? 'From' : 'To' })}</span>
        <select
          value={shape}
          aria-label={t(side === 'from' ? 'filter.from' : 'filter.to', { defaultValue: side === 'from' ? 'From' : 'To' })}
          onChange={ev => changeTime(index, side, { type: ev.target.value })}
        >
          {TIME_SHAPES.map(f => (
            <option key={f} value={f}>
              {f === 'PageTimestamp' ? t('filter.pageTimestamp') : t(`filter.time.${f.toLowerCase()}`, { defaultValue: f })}
            </option>
          ))}
        </select>
        {(shape === 'Last' || shape === 'Next') && (
          <>
            <input
              type="number"
              min={0}
              value={config.amount ?? ''}
              placeholder="0"
              aria-label={t('props.aggrid.amount', { defaultValue: 'Amount' })}
              onChange={ev => changeTime(index, side, { amount: parseInt(ev.target.value, 10) || 0 })}
            />
            <select
              value={config.unit || 'days'}
              aria-label={t('props.aggrid.unit', { defaultValue: 'Unit' })}
              onChange={ev => changeTime(index, side, { unit: ev.target.value })}
            >
              {UNITS.map(u => (
                <option key={u} value={u}>
                  {t(`filter.unit.${u}`, { defaultValue: u })}
                </option>
              ))}
            </select>
          </>
        )}
        {shape === 'PageTimestamp' && (
          <div data-props-legacy className="apb-props-legacy">
            <PageTimestampFields config={config} onChange={patch => changeTime(index, side, patch)} />
          </div>
        )}
      </div>
    );
  };

  return (
    <PropGroup title={t('props.filters.defaultSystemFilters', { defaultValue: 'Default system filters' })}>
      <p className="apb-prop-field__hint">
        {t('props.filters.defaultSystemFiltersHelp', { defaultValue: 'Applied automatically when the page opens. Users can edit or remove them at runtime.' })}
      </p>
      {entries.length === 0 ? (
        <p className="apb-prop-note">{t('props.filters.noDefaultFilters', { defaultValue: 'No default filters defined.' })}</p>
      ) : (
        <div>
          {entries.map((entry: any, index: number) => (
            <div key={index} className="apb-grid-item">
              <div className="apb-grid-inline">
                <select
                  value={entry.column || ''}
                  aria-label={t('props.common.column', { defaultValue: 'Column' })}
                  onChange={ev => edit(index, { column: ev.target.value, value: '', expression: undefined, label: undefined })}
                >
                  <option value="">{t('props.filters.chooseColumn', { defaultValue: 'Column…' })}</option>
                  {filterableColumns.map(c => (
                    <option key={c} value={c}>
                      {columnLabel(c)}
                    </option>
                  ))}
                </select>
                <label className="apb-grid-check">
                  <input type="checkbox" checked={entry.enabled !== false} onChange={ev => edit(index, { enabled: ev.target.checked })} />
                  {t('builder.activeBadge', { defaultValue: 'Active' })}
                </label>
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  title={t('props.filters.removeDefaultFilter', { defaultValue: 'Remove default filter' })}
                  aria-label={t('props.filters.removeDefaultFilter', { defaultValue: 'Remove default filter' })}
                  onClick={() => {
                    const list = read();
                    list.splice(index, 1);
                    write(list);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {isTime(entry.column) ? (
                <>
                  {timeSide(index, entry, 'from')}
                  {timeSide(index, entry, 'to')}
                </>
              ) : (
                <div className="apb-grid-inline">
                  <select
                    value={entry.operator || 'equals'}
                    aria-label={t('props.aggrid.operator', { defaultValue: 'Operator' })}
                    onChange={ev => edit(index, { operator: ev.target.value })}
                  >
                    <option value="equals">=</option>
                    <option value="not_equals">≠</option>
                    <option value="greater_than">&gt;</option>
                    <option value="less_than">&lt;</option>
                  </select>
                  {isTenant(entry.column) ? (
                    // Tenant column: the default is a symbol, not a number - a fixed
                    // number would be the tenant of whoever built the page.
                    <select
                      value={entry.value === OWN_TENANT ? OWN_TENANT : ''}
                      aria-label={t('props.filters.value', { defaultValue: 'Value' })}
                      onChange={ev => edit(index, { value: ev.target.value, expression: undefined, label: undefined })}
                    >
                      <option value="">{t('props.filters.noTenantDefault', { defaultValue: 'No default (all visible tenants)' })}</option>
                      <option value={OWN_TENANT}>{t('props.filters.ownTenant', { defaultValue: 'Own tenant of the signed-in user' })}</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={typeof entry.value === 'object' ? '' : (entry.value ?? '')}
                      aria-label={t('props.filters.value', { defaultValue: 'Value' })}
                      placeholder={t('props.filters.value', { defaultValue: 'Value' })}
                      onChange={ev => edit(index, { value: ev.target.value, expression: undefined })}
                    />
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <div>
        <button
          type="button"
          className="apb-grid-btn apb-prop-button"
          onClick={() => write([...entries, { column: '', operator: 'equals', value: '', enabled: true }])}
        >
          <Plus size={14} aria-hidden="true" /> {t('props.filters.addDefaultFilter', { defaultValue: 'Add default filter' })}
        </button>
      </div>
    </PropGroup>
  );
};
