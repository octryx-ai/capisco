import { formatDateTime } from '../../viz/format';

/**
 * Time axis labels for the state timeline.
 *
 * The unit follows the span, so that short ranges do not print the same
 * minute five times ("17:03 17:03 17:03 ..."):
 *  - under 2 minutes: HH:mm:ss
 *  - under 1 day: HH:mm, but HH:mm:ss as soon as minutes cannot tell the ticks
 *    apart honestly - two neighbours would read the same, or the tick step is
 *    under 10 minutes (cutting off the seconds would then misstate the spacing
 *    by more than 10%, e.g. 17:03 17:04 17:05 17:06 17:08 for even 75 s steps)
 *  - 1 to 3 days: date and time
 *  - over 3 days: date
 * And no two neighbouring labels are ever the same text: a repeat is blanked.
 */

export type TimeAxisUnit = 'timeSeconds' | 'time' | 'datetime' | 'date';

const MINUTE = 60_000;
const DAY = 86_400_000;

export const timeAxisUnit = (span: number, ticks: number[]): TimeAxisUnit => {
  if (!Number.isFinite(span) || span < 2 * MINUTE) return 'timeSeconds';
  if (span < DAY) {
    const step = ticks.length > 1 ? Math.min(...ticks.slice(1).map((t, i) => t - ticks[i])) : span;
    if (step < 10 * MINUTE) return 'timeSeconds';
    const labels = ticks.map((t) => formatDateTime(t, 'time'));
    return labels.some((l, i) => i > 0 && l === labels[i - 1]) ? 'timeSeconds' : 'time';
  }
  return span <= 3 * DAY ? 'datetime' : 'date';
};

/** Tick labels in the given unit; a label equal to the last shown one becomes '' (not drawn). */
export const timeAxisLabels = (ticks: number[], unit: TimeAxisUnit): string[] => {
  let last: string | null = null;
  return ticks.map((t) => {
    const label = formatDateTime(t, unit);
    if (label === last) return '';
    last = label;
    return label;
  });
};
