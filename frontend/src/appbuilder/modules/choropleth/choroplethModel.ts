import { toNumber } from '../../viz/format';
import { aggregate } from '../vizkit';
import type { Agg } from '../vizkit';
import { canonicalCode } from '../countrycontext/countryModel';
import type { CountryShape } from '../countrycontext/countryModel';

/**
 * Choropleth model: rows with a country code (ISO2, ISO3 or ISO numeric, as the bundled Natural Earth
 * outlines carry them) and a value -> one value per country. Codes without an outline are counted, never
 * guessed.
 */
export interface CountryValue {
  shape: CountryShape;
  value: number | null;
  rows: number;
  /** raw code of the first row (the click's point.x) */
  raw: unknown;
}

export interface ChoroplethModel {
  byShape: Map<string, CountryValue>;
  /** code -> rows, for codes without an outline */
  unknown: Map<string, number>;
  values: number[];
}

const EMPTY = new Set(['', '0', 'N/A', 'UNKNOWN', 'NULL', '-', '–']);

export const aliasIndex = (shapes: CountryShape[]): Map<string, CountryShape> => {
  const index = new Map<string, CountryShape>();
  shapes.forEach(s => s.aliases.forEach(a => { const k = canonicalCode(a); if (!index.has(k)) index.set(k, s); }));
  return index;
};

export const buildChoropleth = (rows: any[], countryField: string, valueField: string, agg: Agg, index: Map<string, CountryShape>): ChoroplethModel => {
  const acc = new Map<string, { shape: CountryShape; values: number[]; rows: number; raw: unknown }>();
  const unknown = new Map<string, number>();
  rows.forEach(r => {
    const raw = r?.[countryField];
    const code = canonicalCode(raw);
    if (EMPTY.has(code)) return;
    const shape = index.get(code);
    if (!shape) { unknown.set(code, (unknown.get(code) || 0) + 1); return; }
    const slot = acc.get(shape.id) || { shape, values: [], rows: 0, raw };
    slot.rows += 1;
    const v = valueField ? toNumber(r?.[valueField]) : null;
    if (v !== null) slot.values.push(v);
    acc.set(shape.id, slot);
  });
  const byShape = new Map<string, CountryValue>();
  const values: number[] = [];
  acc.forEach((slot, id) => {
    const value = aggregate(slot.values, slot.rows, valueField ? agg : 'count');
    byShape.set(id, { shape: slot.shape, value, rows: slot.rows, raw: slot.raw });
    if (value !== null) values.push(value);
  });
  return { byShape, unknown, values };
};

/** viewBox of the countries with data (padded), or the world without Antarctica. */
export const WORLD_BOX = '-170 -84 350 144';
export const EUROPE_BOX = '-25 -72 70 38';

export const fitBox = (shapes: CountryShape[]): string => {
  if (shapes.length === 0) return WORLD_BOX;
  const boxes = shapes.map(s => s.focusBounds || s.bounds);
  const x0 = Math.min(...boxes.map(b => b[0]));
  const y0 = Math.min(...boxes.map(b => b[1]));
  const x1 = Math.max(...boxes.map(b => b[2]));
  const y1 = Math.max(...boxes.map(b => b[3]));
  const w = Math.max(30, x1 - x0);
  const h = Math.max(18, y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return `${(cx - w * 0.6).toFixed(1)} ${(cy - h * 0.6).toFixed(1)} ${(w * 1.2).toFixed(1)} ${(h * 1.2).toFixed(1)}`;
};
