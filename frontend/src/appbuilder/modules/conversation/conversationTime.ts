import type { TFunc } from '../../../utils/translateFunction';
import { dayKey } from './conversationModel';

/** Time of an entry: only the clock time, since the day separator above names the day. */
export const clockTime = (time: number | null, locale: string, rawTime?: unknown): string =>
  time === null ? String(rawTime ?? '') : new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(time);

/** Full date and time, for the tooltip and for references to another entry. */
export const fullTime = (time: number | null, locale: string): string =>
  time === null ? '' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(time);

/** Label of a day separator: Today, Yesterday or the date. */
export const dayLabel = (time: number | null, locale: string, t: TFunc, now = Date.now()): string => {
  if (time === null) return t('conversation.undated', { defaultValue: 'Without date' });
  const key = dayKey(time);
  if (key === dayKey(now)) return t('conversation.today', { defaultValue: 'Today' });
  if (key === dayKey(now - 86400000)) return t('conversation.yesterday', { defaultValue: 'Yesterday' });
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(time);
};
