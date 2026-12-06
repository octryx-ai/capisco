import { seriesColor, sequentialStep, toNumber } from '../../viz';
import { pinnedColor } from '../vizkit/colors';
import type { VizTheme } from '../../viz';
import { uiLocale } from '../../../utils/intlLocale';

export const GROUP_CEILING = 8;
/** Opaque token for the bundled rest; the word comes from the translation. */
export const OTHER = '__other__';
export const MAX_GROUP_LEVELS = 3;

export interface Leaf {
  label: string;
  value: number;
  /** group values from the outermost level down; the first one is OTHER when bundled */
  path: string[];
  group: string;
  colorValue: number | null;
  fill: string;
}

export interface TreemapFields {
  labelField: string;
  valueField: string;
  groupFields: string[];
  colorField: string;
  dataLimit: number;
  /** Group value -> colour or status token (colorMap); groups without an entry keep their slot. */
  colorMap?: Record<string, string>;
}

/** groupField is a comma list of up to three columns, outermost first. */
export const groupFieldsOf = (raw: unknown): string[] =>
  String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, MAX_GROUP_LEVELS);

interface Node {
  name: string;
  value?: number;
  children?: Node[];
  [key: string]: unknown;
}

/** recharts data: one nesting level per group column, the leaves at the bottom. */
const nest = (leaves: Leaf[], depth: number, levels: number, order: string[]): Node[] => {
  if (depth === levels) return leaves.map(l => ({ name: l.label, value: l.value, group: l.group, path: l.path, colorValue: l.colorValue, fill: l.fill }));
  const byKey = new Map<string, Leaf[]>();
  leaves.forEach(l => {
    const list = byKey.get(l.path[depth]);
    if (list) list.push(l);
    else byKey.set(l.path[depth], [l]);
  });
  const keys = depth === 0 ? order.filter(k => byKey.has(k)) : Array.from(byKey.keys());
  return keys.map(key => ({ name: key, children: nest(byKey.get(key)!, depth + 1, levels, order) }));
};

/** The first leaf of a top-level group: recharts lays it out in the group's top-left corner, where its name goes. */
const markOpener = (node: Node, group: string) => {
  if (node.children && node.children.length > 0) markOpener(node.children[0], group);
  else node.opensGroup = group;
};

/**
 * Tiles from the rows (positive values only, the largest dataLimit stay), the eight top-level groups with the highest
 * sums kept and the rest bundled as OTHER. Group colours follow the alphabetical order so a filter does not recolour
 * the survivors; a colorField, or without groups the value itself, colours on a sequential scale instead.
 */
export const prepareTreemap = (rows: any[], f: TreemapFields, theme: VizTheme) => {
  const valid: Array<Omit<Leaf, 'fill' | 'group'>> = [];
  let invalid = 0;
  rows.forEach(r => {
    const v = toNumber(r?.[f.valueField]);
    if (v === null || v <= 0) {
      if (r !== null && r !== undefined) invalid += 1;
      return;
    }
    valid.push({
      label: String(r?.[f.labelField] ?? '-'),
      value: v,
      path: f.groupFields.map(g => String(r?.[g] ?? '-')),
      colorValue: f.colorField ? toNumber(r?.[f.colorField]) : null
    });
  });
  const total = valid.reduce((s, e) => s + e.value, 0);
  const shownRaw = [...valid].sort((a, b) => b.value - a.value).slice(0, f.dataLimit);
  const droppedLeaves = valid.length - shownRaw.length;

  let colorOrder: string[] = [];
  let droppedGroups = 0;
  let grouped = shownRaw.map(e => ({ ...e, group: e.path[0] ?? '' }));
  if (f.groupFields.length > 0) {
    const sums = new Map<string, number>();
    grouped.forEach(e => sums.set(e.group, (sums.get(e.group) || 0) + e.value));
    const ranked = Array.from(sums.entries()).sort((a, b) => b[1] - a[1]);
    const kept = new Set(ranked.slice(0, GROUP_CEILING).map(([name]) => name));
    droppedGroups = ranked.length - kept.size;
    colorOrder = Array.from(kept).sort((a, b) => a.localeCompare(b, uiLocale()));
    grouped = grouped.map(e => (kept.has(e.group) ? e : { ...e, group: OTHER, path: [OTHER, ...e.path.slice(1)] }));
  }

  const colorValues = grouped.map(e => e.colorValue).filter((v): v is number => v !== null);
  const colorRange = f.colorField && colorValues.length ? { lo: Math.min(...colorValues), hi: Math.max(...colorValues) } : null;
  const max = shownRaw.length > 0 ? shownRaw[0].value : 1;
  const fillOf = (e: (typeof grouped)[number]): string => {
    if (f.colorField) {
      if (e.colorValue === null || !colorRange) return theme.deemphasis;
      const width = colorRange.hi - colorRange.lo;
      return sequentialStep(theme, width === 0 ? 0.5 : (e.colorValue - colorRange.lo) / width);
    }
    if (f.groupFields.length === 0) return sequentialStep(theme, e.value / (max || 1));
    const idx = colorOrder.indexOf(e.group);
    if (e.group === OTHER) return theme.deemphasis;
    return pinnedColor(theme, f.colorMap || {}, e.group) ?? seriesColor(theme, idx < 0 ? 0 : idx);
  };
  const leaves: Leaf[] = grouped.map(e => ({ ...e, fill: fillOf(e) }));
  const data = nest(leaves, 0, f.groupFields.length, [...colorOrder, OTHER]);
  if (f.groupFields.length > 0) data.forEach(group => markOpener(group, group.name));
  return { leaves, data, total, colorOrder, colorRange, droppedLeaves, droppedGroups, invalid };
};
