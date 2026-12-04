import { browserTimeZone } from '../../../../utils/timeZones';
import { chooseStep, DAY, HOUR, localDate, startOfLocalDate, tickLabel, timeTicks, toWall, zoomDomain, majorStep, safeTimeZone } from '../timeScale';

const BER = 'Europe/Paris';
const wallParts = (t: number, zone: string) => { const d = new Date(toWall(t, zone)); return { h: d.getUTCHours(), m: d.getUTCMinutes() }; };

test('the step keeps ticks apart: five days on 1400 px give 6-hour ticks, one hour gives 5-minute ticks', () => {
  expect(chooseStep(5 * DAY, 1400, 52)).toMatchObject({ unit: 'hour', count: 6 });
  expect(chooseStep(HOUR, 1400, 52)).toMatchObject({ unit: 'minute', count: 5 });
  expect(chooseStep(400 * DAY, 1000, 52)).toMatchObject({ unit: 'month' });
});

test('hour ticks sit on whole Paris hours, also across the autumn clock change (no duplicates)', () => {
  const lo = Date.UTC(2026, 9, 24, 20, 0); // 24 Oct 22:00 CEST
  const hi = Date.UTC(2026, 9, 25, 6, 0);  // 25 Oct 07:00 CET
  const ticks = timeTicks(lo, hi, { unit: 'hour', count: 1, approx: HOUR }, BER);
  expect(ticks.every((t, i) => i === 0 || t > ticks[i - 1])).toBe(true);
  expect(ticks.every(t => wallParts(t, BER).m === 0)).toBe(true);
  // 10 h of real time, one wall hour (02:00) seen twice by the clock but drawn once
  expect(ticks.length).toBeGreaterThanOrEqual(10);
  expect(new Set(ticks.map(t => tickLabel(t, { unit: 'hour', count: 1, approx: HOUR }, BER, 'fr-FR'))).size).toBe(ticks.length);
});

test('day ticks are local midnights of the configured zone, not of UTC', () => {
  const lo = Date.UTC(2026, 6, 27, 0, 0), hi = Date.UTC(2026, 6, 31, 0, 0);
  const days = timeTicks(lo, hi, { unit: 'day', count: 1, approx: DAY }, BER);
  days.forEach(t => expect(wallParts(t, BER)).toEqual({ h: 0, m: 0 }));
  expect(new Date(days[0]).getUTCHours()).toBe(22); // midnight in Paris (CEST) is 22:00 UTC
  expect(majorStep({ unit: 'hour', count: 6, approx: 6 * HOUR }).unit).toBe('day');
});

test('local dates round-trip for the date inputs and page parameters', () => {
  const start = startOfLocalDate('2026-07-27', BER)!;
  expect(localDate(start, BER)).toBe('2026-07-27');
  expect(localDate(start - 1, BER)).toBe('2026-07-26');
  expect(startOfLocalDate('2026-07-27', BER, 1)! - start).toBe(DAY);
  expect(startOfLocalDate('27.07.2026', BER)).toBeNull();
});

test('zoom keeps the instant under the pointer in place and respects the span limits', () => {
  const [lo, hi] = zoomDomain(0, 100 * HOUR, 0.5, 80 * HOUR);
  expect(hi - lo).toBe(50 * HOUR);
  expect((80 * HOUR - lo) / (hi - lo)).toBeCloseTo(0.8);
  const [a, b] = zoomDomain(0, HOUR, 0.001, 0);
  expect(b - a).toBe(10 * 60_000);
});

test('an unknown time zone falls back to UTC instead of breaking the widget', () => {
  expect(safeTimeZone('Mars/Olympus')).toBe('UTC');
  expect(safeTimeZone('')).toBe(browserTimeZone());
});
