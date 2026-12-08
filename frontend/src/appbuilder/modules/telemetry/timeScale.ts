import { useSyncExternalStore } from 'react';
import { durationText } from './traceModel';

const STEPS = [1, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800]
  .map((s) => s * 1000);

/** Time ticks on round steps, about one per `px` pixels, with labels as short as the span allows. */
export const timeTicks = (from: number, to: number, width: number, px = 110): { t: number; label: string }[] => {
  const want = Math.max(2, Math.floor(width / px));
  const step = STEPS.find((s) => (to - from) / s <= want) || STEPS[STEPS.length - 1];
  const offset = new Date().getTimezoneOffset() * 60000;
  const first = Math.ceil((from - offset) / step) * step + offset;
  const out: { t: number; label: string }[] = [];
  for (let t = first; t <= to && out.length < 40; t += step) out.push({ t, label: timeLabel(t, step, to - from) });
  return out;
};

const pad = (n: number) => String(n).padStart(2, '0');

export const timeLabel = (t: number, step: number, span: number): string => {
  const d = new Date(t);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (step < 60000) return `${hm}:${pad(d.getSeconds())}`;
  if (span <= 86400000 && !(d.getHours() === 0 && d.getMinutes() === 0)) return hm;
  if (step >= 86400000 || (d.getHours() === 0 && d.getMinutes() === 0)) return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${hm}`;
};

/** A full moment for tooltips: "08.12. 17:42:10". */
export const momentText = (t: number): string => {
  const d = new Date(t);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Value ticks from 0 (or the minimum, if negative) to a round maximum. */
export const valueTicks = (min: number, max: number, count = 4, integer = false): number[] => {
  // nothing above zero (no failures at all): one plain step instead of ticks too small to tell apart
  const lo = Math.min(0, min), hi = max > lo + 1e-6 ? max : lo + 1;
  const raw = Math.max(integer ? 1 : 0, (hi - lo) / count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999 && out.length < 12; v += step) out.push(Number(v.toPrecision(12)));
  return out;
};

export type Unit = 'short' | 'percent' | 'percentunit' | 'ms' | 's' | 'reqps' | 'bytes' | 'none';
export const UNITS: Unit[] = ['short', 'percent', 'percentunit', 'ms', 's', 'reqps', 'bytes', 'none'];

const short = (v: number, decimals?: number): string => {
  const a = Math.abs(v);
  // below one: two significant digits, so 0.005 and 0.01 stay apart
  if (decimals === undefined && a > 0 && a < 1) return String(Number(v.toPrecision(2)));
  const fix = (x: number) => (decimals !== undefined ? x.toFixed(decimals) : x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2))
    .replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  if (a >= 1e9) return `${fix(v / 1e9)}B`;
  if (a >= 1e6) return `${fix(v / 1e6)}M`;
  if (a >= 1e3) return `${fix(v / 1e3)}k`;
  return fix(v);
};

/** A value in its unit: 12.5 %, 850 ms, 3.2 req/s, 1.4 MB. */
export const formatValue = (v: number | null | undefined, unit: Unit = 'short', decimals?: number): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  if (v === 0 && unit !== 'none') return unit === 'percent' || unit === 'percentunit' ? '0 %' : '0';
  switch (unit) {
    case 'percent': return `${short(v, decimals ?? (Math.abs(v) < 10 ? 2 : 1))} %`;
    case 'percentunit': return `${short(v * 100, decimals ?? 1)} %`;
    case 'ms': return durationText(v);
    case 's': return durationText(v * 1000);
    case 'reqps': return `${short(v, decimals)} req/s`;
    case 'bytes': {
      const units = ['B', 'kB', 'MB', 'GB', 'TB'];
      let i = 0, x = v;
      while (Math.abs(x) >= 1024 && i < units.length - 1) { x /= 1024; i++; }
      return `${short(x, decimals ?? 1)} ${units[i]}`;
    }
    case 'none': return String(decimals !== undefined ? v.toFixed(decimals) : v);
    default: return short(v, decimals);
  }
};

// The moment under the pointer, shared by every time chart of the page (the crosshair follows in all of them).
let hover: { t: number | null; source: string | null } = { t: null, source: null };
const listeners = new Set<() => void>();
export const setHoverTime = (t: number | null, source: string | null) => {
  if (hover.t === t && hover.source === source) return;
  hover = { t, source };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const get = () => hover;
export const useHoverTime = () => useSyncExternalStore(subscribe, get, get);
