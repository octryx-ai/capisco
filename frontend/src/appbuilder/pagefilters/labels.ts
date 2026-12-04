import { customOf } from './model';
import { parseWall } from './zone';
import { uiDateLocale } from '../../utils/intlLocale';

type T = (key: string, options?: Record<string, unknown>) => string;

const FIXED: Record<string, [string, string]> = {
  '15m': ['pageFilters.range.15m', 'Last 15 minutes'],
  '1h': ['pageFilters.range.1h', 'Last hour'],
  '6h': ['pageFilters.range.6h', 'Last 6 hours'],
  '24h': ['pageFilters.range.24h', 'Last 24 hours'],
  '7d': ['pageFilters.range.7d', 'Last 7 days'],
  '30d': ['pageFilters.range.30d', 'Last 30 days'],
  today: ['pageFilters.range.today', 'Today'],
  yesterday: ['pageFilters.range.yesterday', 'Yesterday'],
  thisWeek: ['pageFilters.range.thisWeek', 'This week'],
  thisMonth: ['pageFilters.range.thisMonth', 'This month'],
  prevMonth: ['pageFilters.range.prevMonth', 'Previous month']
};

const shortWall = (text: string, locale: string): string => {
  const w = parseWall(text);
  if (!w) return text;
  const date = new Date(Date.UTC(w.y, w.m - 1, w.d, w.h, w.min));
  const midnight = w.h === 0 && w.min === 0;
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric',
      ...(midnight ? {} : { hour: '2-digit', minute: '2-digit' }) }).format(date);
  } catch { return text; }
};

/** "Last 24 hours", "Previous month", "01.10.2026 – 01.11.2026 08:00". */
export const rangeText = (t: T, token: string | undefined, locale = uiDateLocale()): string => {
  if (!token) return '';
  const fixed = FIXED[token];
  if (fixed) return t(fixed[0], { defaultValue: fixed[1] });
  const span = /^(\d{1,5})(m|h|d)$/.exec(token);
  if (span) {
    const n = Number(span[1]);
    if (span[2] === 'm') return t('pageFilters.range.lastMinutes', { defaultValue: 'Last {{n}} minutes', n });
    if (span[2] === 'h') return t('pageFilters.range.lastHours', { defaultValue: 'Last {{n}} hours', n });
    return t('pageFilters.range.lastDays', { defaultValue: 'Last {{n}} days', n });
  }
  const custom = customOf(token);
  if (custom) return `${shortWall(custom.from, locale)} – ${shortWall(custom.to, locale)}`;
  return token;
};

/** "Off", "every 30 s", "every 1 min". */
export const liveText = (t: T, value: string | undefined): string => {
  if (!value || value === 'off') return t('pageFilters.live.off', { defaultValue: 'Off' });
  const m = /^\s*(\d+(?:\.\d+)?)\s*(s|m|h)?\s*$/i.exec(value);
  if (!m) return value;
  const n = Number(m[1]);
  const unit = (m[2] || 's').toLowerCase();
  if (unit === 's') return t('pageFilters.live.seconds', { defaultValue: 'every {{n}} s', n });
  if (unit === 'm') return t('pageFilters.live.minutes', { defaultValue: 'every {{n}} min', n });
  return t('pageFilters.live.hours', { defaultValue: 'every {{n}} h', n });
};
