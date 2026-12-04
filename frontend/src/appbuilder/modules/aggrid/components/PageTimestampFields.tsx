import { useTranslation } from 'react-i18next';
import type { TimeConfig } from '../utils/timeExpression';
import { browserTimeZone } from '../../../../utils/timeZones';

/** Shared visual controls for Builder defaults and the runtime date filter. */
export function PageTimestampFields({ config, onChange }: { config: TimeConfig; onChange: (patch: Partial<TimeConfig>) => void }) {
  const { t } = useTranslation();
  const style = {
    width: '100%',
    padding: 6,
    border: '1px solid var(--apb-border)',
    borderRadius: 'var(--apb-radius-sm)',
    color: 'var(--apb-text)',
    background: 'var(--apb-surface)'
  };
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 150 }}>
      <label>
        {t('filter.anchorParameter')}
        <input
          aria-label={t('filter.anchorParameter')}
          style={style}
          value={config.parameter || 'anchor_timestamp_utc'}
          onChange={e => onChange({ parameter: e.target.value })}
        />
      </label>
      <label>
        {t('filter.offsetDays')}
        <input
          aria-label={t('filter.offsetDays')}
          style={style}
          type="number"
          min={-366}
          max={366}
          step={1}
          value={config.offsetDays ?? 0}
          onChange={e => onChange({ offsetDays: Number(e.target.value) })}
        />
      </label>
      <label>
        {t('tableTimestampFilter.offsetDaysFilter')}
        <input style={style} value={config.offsetDaysFilter || ''} onChange={e => onChange({ offsetDaysFilter: e.target.value })} />
      </label>
      {config.offsetDaysFilter && (
        <label>
          {t('tableTimestampFilter.offsetDaysMultiplier')}
          <input
            style={style}
            type="number"
            value={config.offsetDaysMultiplier ?? 1}
            onChange={e => onChange({ offsetDaysMultiplier: Number(e.target.value) })}
          />
        </label>
      )}
      <label>
        {t('filter.anchorTimeZone')}
        <input
          aria-label={t('filter.anchorTimeZone')}
          style={style}
          value={config.timeZone || browserTimeZone()}
          onChange={e => onChange({ timeZone: e.target.value })}
        />
      </label>
      <label>
        {t('filter.anchorEdge')}
        <select
          aria-label={t('filter.anchorEdge')}
          style={style}
          value={config.edge || 'instant'}
          onChange={e => onChange({ edge: e.target.value as TimeConfig['edge'] })}
        >
          {(['instant', 'startOfDay', 'endOfDay'] as const).map(edge => (
            <option key={edge} value={edge}>
              {t(`filter.anchor.${edge}`)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
