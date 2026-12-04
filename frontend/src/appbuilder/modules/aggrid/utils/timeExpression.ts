import { browserTimeZone } from '../../../../utils/timeZones';
/**
 * Turn a relative time specification into an SQL expression. This conversion stood in the code three times
 * - in the system filter dialog, in the filter bar and in the save dialog.
 */
export interface TimeConfig {
  type?: string;
  edge?: 'instant' | 'startOfDay' | 'endOfDay';
  parameter?: string;
  offsetDays?: number;
  offsetDaysFilter?: string;
  offsetDaysMultiplier?: number;
  timeZone?: string;
  amount?: number;
  unit?: string;
  value?: string | Date | null;
}

/** A timestamp always belongs in quotes. */
const asTimestamp = (value: string | Date): string => {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return /^'.*'$/.test(text) ? text : `'${text}'`;
};

export const toSqlExpression = (config?: TimeConfig): string => {
  if (!config) return 'NOW()';

  switch (config.type) {
    case 'PageTimestamp': {
      const raw = (window as any).appBuilderPageParams?.[config.parameter || 'anchor_timestamp_utc'];
      const epoch = /^\d{10,13}$/.test(String(raw || '')) ? Number(raw) : NaN;
      if (!Number.isFinite(epoch)) return 'NULL';
      const date = new Date(epoch < 10000000000 ? epoch * 1000 : epoch);
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: config.timeZone || browserTimeZone(),
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23'
        }).formatToParts(date);
        const get = (type: string) => parts.find(p => p.type === type)?.value || '';
        // Offset calendar days in the source timezone; crossing DST must not shift the wall clock.
        const filterValue = config.offsetDaysFilter ? (window as any).appBuilderPageFilters?.[config.offsetDaysFilter] : undefined;
        const requestedOffset = config.offsetDaysFilter ? Number(filterValue) * (config.offsetDaysMultiplier ?? 1) : Number(config.offsetDays) || 0;
        if (
          config.offsetDaysFilter &&
          (filterValue == null || String(filterValue).trim() === '' || !Number.isInteger(requestedOffset) || Math.abs(requestedOffset) > 366)
        )
          return 'NULL';
        const offset = Math.trunc(Math.max(-366, Math.min(366, requestedOffset)));
        const calendar = new Date(Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')) + offset));
        const day = calendar.toISOString().slice(0, 10);
        const instant = `${get('hour')}:${get('minute')}:${get('second')}.${String(date.getUTCMilliseconds()).padStart(3, '0')}`;
        const time = config.edge === 'startOfDay' ? '00:00:00.000000' : config.edge === 'endOfDay' ? '23:59:59.999999' : instant;
        return `'${day} ${time}'`;
      } catch {
        return 'NULL';
      }
    }
    case 'Fixed':
      // Without an instant set, better the current one than a broken
      // condition - a missing value must not tear the page apart.
      return config.value === undefined || config.value === null || config.value === '' ? 'NOW()' : asTimestamp(config.value);
    case 'Now':
      return 'NOW()';
    case 'Today':
      return 'CURRENT_DATE';
    case 'Yesterday':
      return "CURRENT_DATE - INTERVAL '1 day'";
    case 'Tomorrow':
      return "CURRENT_DATE + INTERVAL '1 day'";
    case 'Last':
    case 'Next': {
      // INTERVAL has no unit of its own for weeks - convert them to days.
      const unit = config.unit === 'weeks' ? 'days' : config.unit || 'days';
      const count = config.unit === 'weeks' ? (config.amount || 0) * 7 : config.amount || 0;
      const sign = config.type === 'Last' ? '-' : '+';
      return `NOW() ${sign} INTERVAL '${count} ${unit}'`;
    }
    default:
      return 'NOW()';
  }
};

/** The complete condition "from <> to". */
export const toTimeRange = (from?: TimeConfig, to?: TimeConfig): string => `${toSqlExpression(from)} <> ${toSqlExpression(to)}`;
