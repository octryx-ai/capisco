import { timeMs } from '../vizkit';

/**
 * Gantt model: free start/end bars per row, rows grouped into lanes (team, queue, tenant ...). A row is one
 * label within a lane; several bars of the same label share it.
 */
export interface GanttBar {
  start: number;
  end: number;
  open: boolean;
  rawLabel: unknown;
  rawStart: unknown;
  rawEnd: unknown;
  lane: string;
  rawLane: unknown;
  colorKey: string;
  row: Record<string, unknown>;
}

export interface GanttRow { key: string; label: string; lane: string; bars: GanttBar[] }
export interface GanttLane { name: string; rows: GanttRow[] }
export interface GanttModel { lanes: GanttLane[]; min: number; max: number; skipped: number; bars: number }

export interface GanttInput {
  labelField: string;
  startField: string;
  endField: string;
  laneField?: string;
  colorField?: string;
  now: number;
}

const text = (v: unknown) => (v === null || v === undefined || v === '' ? '–' : String(v));

export const buildGantt = (rows: any[], i: GanttInput): GanttModel => {
  const lanes = new Map<string, Map<string, GanttRow>>();
  let skipped = 0;
  let bars = 0;
  let min = Infinity;
  let max = -Infinity;
  rows.forEach(r => {
    const start = timeMs(r?.[i.startField]);
    if (start === null) { skipped++; return; }
    const endRaw = timeMs(r?.[i.endField]);
    const open = endRaw === null;
    const end = open ? Math.max(start, i.now) : Math.max(start, endRaw);
    const lane = i.laneField ? text(r?.[i.laneField]) : '';
    const label = text(r?.[i.labelField]);
    const bar: GanttBar = { start, end, open, rawLabel: r?.[i.labelField], rawStart: r?.[i.startField], rawEnd: r?.[i.endField], lane,
      rawLane: i.laneField ? r?.[i.laneField] : undefined, colorKey: i.colorField ? text(r?.[i.colorField]) : lane || label, row: r };
    const byLabel = lanes.get(lane) || new Map<string, GanttRow>();
    const row = byLabel.get(label) || { key: `${lane}\u0001${label}`, label, lane, bars: [] };
    row.bars.push(bar);
    byLabel.set(label, row);
    lanes.set(lane, byLabel);
    bars++;
    min = Math.min(min, start);
    max = Math.max(max, end);
  });
  const out: GanttLane[] = [...lanes.entries()].map(([name, byLabel]) => ({
    name,
    rows: [...byLabel.values()].map(r => ({ ...r, bars: r.bars.sort((a, b) => a.start - b.start) }))
      .sort((a, b) => a.bars[0].start - b.bars[0].start || a.label.localeCompare(b.label))
  }));
  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { lanes: out, min: Number.isFinite(min) ? min : i.now, max: Number.isFinite(max) ? max : i.now, skipped, bars };
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const STEPS = [HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 91 * DAY];

/** Round time ticks (local midnight from a day on, Mondays from a week on) - at most `count`. */
export const timeTicks = (min: number, max: number, count: number): number[] => {
  const span = Math.max(1, max - min);
  const step = STEPS.find(s => span / s <= Math.max(2, count)) || STEPS[STEPS.length - 1];
  const d = new Date(min);
  if (step >= DAY) {
    d.setHours(0, 0, 0, 0);
    if (step >= 7 * DAY && step < 30 * DAY) d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    if (step >= 30 * DAY) d.setDate(1);
  } else {
    d.setMinutes(0, 0, 0);
    d.setHours(Math.floor(d.getHours() / (step / HOUR)) * (step / HOUR));
  }
  const ticks: number[] = [];
  for (let t = d.getTime(); t <= max; ) {
    if (t >= min) ticks.push(t);
    if (step >= 30 * DAY) {
      const n = new Date(t);
      n.setMonth(n.getMonth() + (step >= 91 * DAY ? 3 : 1));
      t = n.getTime();
    } else if (step >= DAY) {
      const n = new Date(t);
      n.setDate(n.getDate() + step / DAY);
      t = n.getTime();
    } else t += step;
    if (ticks.length > 60) break;
  }
  return ticks;
};
