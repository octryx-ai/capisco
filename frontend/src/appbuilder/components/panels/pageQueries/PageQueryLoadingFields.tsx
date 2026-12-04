import React from 'react';
import { useTranslation } from 'react-i18next';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import { MIN_REFRESH_INTERVAL_MS } from '../../../store/slices/pageQuerySlice';
import { PropField, PropGroup, PropRow, ToggleField } from '../../props';

/**
 * When and how much a page query loads: row limit, timeout, the loading mode
 * (on page load / on first use / manual), input-driven refresh and the
 * refresh interval. Same fields and value rules as before.
 */
export const PageQueryLoadingFields: React.FC<{ query: PageQueryDef; onChange: (patch: Partial<PageQueryDef>) => void }> = ({ query: q, onChange }) => {
  const { t } = useTranslation();
  const isProvider = q.kind === 'provider';
  return (
    <PropGroup title={t('props.pageQuery.loading', { defaultValue: 'Loading' })}>
      <PropRow>
        <PropField label={t('pageQueries.rowLimit', { defaultValue: 'Row limit' })}>
          <input
            type="number"
            value={q.limit ?? ''}
            placeholder={t('pageQueries.rowLimitPlaceholder', { defaultValue: 'e.g. 100' })}
            onChange={e => onChange({ limit: e.target.value ? parseInt(e.target.value, 10) : undefined })}
          />
        </PropField>
        {!isProvider && (
          <PropField
            label={t('props.pageQuery.timeout', { defaultValue: 'Query timeout' })}
            unit="ms"
            hint={t('props.pageQuery.timeoutHint', { defaultValue: 'Empty: server default' })}
          >
            <input
              type="number"
              min="1"
              step="1"
              value={q.timeoutMs ?? ''}
              onChange={e => onChange({ timeoutMs: e.target.value === '' ? undefined : Number(e.target.value) })}
            />
          </PropField>
        )}
      </PropRow>
      <ToggleField
        label={t('props.pageQuery.runOnLoad', { defaultValue: 'Run on page load' })}
        checked={q.runOnLoad !== false && q.loadOnFirstUse !== true}
        onChange={checked => onChange({ runOnLoad: checked, ...(checked ? { loadOnFirstUse: false } : {}) })}
      />
      <ToggleField
        label={t('pageQueries.loadOnFirstUse', { defaultValue: 'Load when a widget first uses the query' })}
        hint={t('pageQueries.loadOnFirstUseHint', {
          defaultValue: 'For queryName consumers in tabs. After the first use, normal filter, selection and refresh rules apply.'
        })}
        checked={q.loadOnFirstUse === true}
        onChange={checked => onChange({ loadOnFirstUse: checked, ...(checked ? { runOnLoad: false } : {}) })}
      />
      {!q.derive && !isProvider && (
        <ToggleField
          label={t('pageQueries.keepSnapshot', { defaultValue: 'Keep snapshot when filter SQL is unchanged' })}
          checked={q.reuseOnSameSqlFilters === true}
          onChange={checked => onChange({ reuseOnSameSqlFilters: checked })}
        />
      )}
      {!q.derive && (
        <ToggleField
          label={t('pageQuery.autoRunOnInput', { defaultValue: 'Refresh when a bound input changes' })}
          checked={q.autoRunOnInput === true}
          onChange={checked => onChange({ autoRunOnInput: checked })}
        />
      )}
      {!q.derive && q.autoRunOnInput === true && (
        <PropRow>
          <PropField label={t('props.pageQuery.inputDelay', { defaultValue: 'Input delay' })} unit="ms">
            <input
              type="number"
              min="0"
              max="2000"
              step="50"
              value={q.inputDebounceMs ?? 250}
              onChange={e => onChange({ inputDebounceMs: Math.max(0, Math.min(2000, Number(e.target.value) || 0)) })}
            />
          </PropField>
          <PropField label={t('pageQuery.inputMinChars', { defaultValue: 'Minimum characters per input' })}>
            <input
              type="number"
              min="0"
              max="50"
              value={q.inputMinChars || 0}
              onChange={e => onChange({ inputMinChars: Math.max(0, Math.min(50, Number(e.target.value) || 0)) })}
            />
          </PropField>
        </PropRow>
      )}
      {!q.derive && (
        <PropField
          label={t('props.pageQuery.refreshInterval', { defaultValue: 'Refresh automatically' })}
          unit="s"
          hint={t('props.pageQuery.refreshIntervalHint', { defaultValue: 'Empty: off. At least {{min}} s.', min: MIN_REFRESH_INTERVAL_MS / 1000 })}
        >
          <input
            type="number"
            min={MIN_REFRESH_INTERVAL_MS / 1000}
            step="1"
            value={q.refreshIntervalMs ? Math.round(q.refreshIntervalMs / 1000) : ''}
            onChange={e =>
              onChange({
                refreshIntervalMs:
                  e.target.value === '' || Number(e.target.value) <= 0
                    ? undefined
                    : Math.max(MIN_REFRESH_INTERVAL_MS, Math.round(Number(e.target.value) * 1000))
              })
            }
          />
        </PropField>
      )}
      {!q.derive && (
        <PropField
          label={t('props.pageQuery.refreshFrom', { defaultValue: 'Live update from filter' })}
          hint={t('props.pageQuery.refreshFromHint', {
            defaultValue: 'Name of a page filter with off / 15s / 30s / 1m / 5m. Set: the viewer decides, the fixed refresh is ignored.'
          })}
        >
          <input
            type="text"
            value={q.refreshFrom || ''}
            placeholder="live"
            onChange={e => onChange({ refreshFrom: e.target.value.trim() === '' ? undefined : e.target.value.trim() })}
          />
        </PropField>
      )}
    </PropGroup>
  );
};
