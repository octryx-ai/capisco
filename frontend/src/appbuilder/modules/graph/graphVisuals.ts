/**
 * What a node or an edge looks like, decided from its data - free of React and
 * of cytoscape, so every rule here is tested on its own.
 *
 *  - icon: a node value (or the node type) -> an icon KEY of the icon library
 *  - badge: a small corner picture (country flag, short text or an icon)
 *  - highlight: a value -> a glow colour (alerted, rejected ...); the page's own
 *    entity (focus) gets a ring
 *  - edges: colour by a value through a mapping, caption formatted (amounts)
 *  - tooltips: configured field lists with label and format
 *
 * Nothing here is on unless a property asks for it: a graph without the new
 * properties draws exactly as before.
 */
import type { MappingItemDto } from '../../services/MappingListService';
import { findMappingItem } from '../../services/mappingListCache';
import type { GraphEdge, GraphNode } from './graphModel';
import { svgDataUrl } from '../../icons/builtinIcons';
import { uiLocale, uiDateLocale } from '../../../utils/intlLocale';
import { formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';

// ------------------------------------------------------------------ parsing

/** A JSON object property ({"value": "x"}) as a lowercase-keyed map; anything else -> empty. */
export const parseMapping = (raw: unknown): Record<string, string> => {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return {};
    try {
      value = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== null && v !== undefined && typeof v !== 'object' && String(v).trim()) out[k.trim().toLowerCase()] = String(v).trim();
  });
  return out;
};

/** The keys of a mapping in their written order (later entries outrank earlier ones for edge colours). */
export const mappingOrder = (raw: unknown): string[] => Object.keys(parseMapping(raw));

/** copy: the node card offers to copy the value (nodeDetailFields). */
export interface FieldSpec {
  field: string;
  targetField?: string;
  label?: string;
  format?: string;
  currency?: string;
  copy?: boolean;
}

/** A JSON list of {field, label, format} (tooltips); entries without a field are dropped. */
export const parseFieldList = (raw: unknown): FieldSpec[] => {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .map(v => (typeof v === 'string' ? { field: v } : v))
    .filter((v): v is FieldSpec => !!v && typeof v === 'object' && typeof (v as any).field === 'string' && !!(v as any).field.trim())
    .slice(0, 20);
};

const SAFE_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const safeColor = (value: unknown): string | undefined => {
  const v = String(value ?? '').trim();
  return SAFE_COLOR.test(v) ? v : undefined;
};

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

// ------------------------------------------------------------------ icons

export interface IconRules {
  /** Node icons are on (nodeIcons = 'on'). */
  enabled: boolean;
  /** Value of the icon field -> icon key (iconMapping, inline). */
  mapping: Record<string, string>;
  /** Mapping list (iconListId): sourceValue -> iconName (+ iconColor for glyph discs). */
  items: MappingItemDto[];
  /** Node type -> icon key (typeIcons): the fallback per type. */
  typeIcons: Record<string, string>;
  /** The group reference list (groupReferenceListId): its iconName per type is the next fallback. */
  groupItems: MappingItemDto[];
  /** Last resort for nodes nothing else matched (defaultIcon); empty = plain circle. */
  defaultIcon?: string;
}

export interface IconChoice {
  key: string;
  color?: string;
}

/**
 * The icon keys to try for a node, best first. The caller takes the first one
 * the icon library can draw - so a value that names no picture falls through
 * to its type, and a type without a picture to the default icon.
 */
export const nodeIconCandidates = (node: GraphNode, rules: IconRules): IconChoice[] => {
  if (!rules.enabled) return [];
  const out: IconChoice[] = [];
  const push = (key: unknown, color?: unknown) => {
    const k = text(key);
    if (k && !out.some(c => c.key === k)) out.push({ key: k, color: safeColor(color) });
  };
  const value = text(node.attrs?.icon);
  if (value) {
    const mapped = rules.mapping[value.toLowerCase()];
    if (mapped) push(mapped);
    const item = findMappingItem(
      rules.items.filter(i => i.isActive !== false),
      value
    );
    if (item?.iconName) push(item.iconName, item.iconColor || item.backgroundColor);
    push(value);
  }
  const group = text(node.group);
  if (group) {
    const typed = rules.typeIcons[group.toLowerCase()];
    if (typed) push(typed);
    const ref = findMappingItem(
      rules.groupItems.filter(i => i.isActive !== false),
      group
    );
    if (ref?.iconName) push(ref.iconName, ref.iconColor || ref.backgroundColor);
    push(group);
  }
  if (rules.defaultIcon) push(rules.defaultIcon);
  return out;
};

/** The first candidate the library can draw: {url, key}; null = keep the plain circle. */
export const pickIcon = (
  candidates: IconChoice[],
  resolve: (key: string, color?: string) => string | null,
  fallbackColor?: string
): { key: string; url: string } | null => {
  for (const c of candidates) {
    const url = resolve(c.key, c.color || fallbackColor);
    if (url) return { key: c.key, url };
  }
  return null;
};

// ------------------------------------------------------------------ badges

export type BadgeKind = 'flag' | 'text' | 'icon';

const escapeXml = (s: string) => s.replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]!);

/** A short text as a small rounded label picture (at most 4 characters). */
export const textBadgeUrl = (value: string, color = '#33384d'): string => {
  const label = escapeXml(value.slice(0, 4).toUpperCase());
  const width = 16 + label.length * 9;
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 4}" height="96" viewBox="0 0 ${width} 24"><rect x="1" y="1" width="${width - 2}" height="22" rx="7" fill="${color}" stroke="#ffffff" stroke-width="2"/>` +
      `<text x="${width / 2}" y="16.5" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" fill="#ffffff" text-anchor="middle">${label}</text></svg>`
  );
};

/**
 * The badge picture of a node.
 *  flag: the value is a country (ISO alpha-2/alpha-3/numeric) -> its flag; no country -> no badge
 *  text: the value itself, short
 *  icon: the value is an icon key
 */
export const nodeBadge = (
  node: GraphNode,
  kind: BadgeKind,
  deps: { flagUrl: (code: unknown) => string | null; iconUrl: (key: string) => string | null }
): string | null => {
  const value = text(node.attrs?.badge);
  if (!value) return null;
  if (kind === 'text') return textBadgeUrl(value);
  if (kind === 'icon') return deps.iconUrl(value);
  return deps.flagUrl(value);
};

// ------------------------------------------------------------------ highlight

const FALSY = new Set(['', '0', 'false', 'no', 'n', 'none', 'null', 'off', '-']);

/**
 * The glow colour of a node: its highlight value through highlightColors; with
 * no mapping configured every "true-ish" value (1, true, yes, on ...) glows
 * in the default colour. null = no glow.
 */
export const highlightColor = (node: GraphNode, colors: Record<string, string>, defaultColor: string): string | null => {
  const value = text(node.attrs?.highlight);
  if (!value) return null;
  if (Object.keys(colors).length > 0) return safeColor(colors[value.toLowerCase()]) || null;
  return FALSY.has(value.toLowerCase()) ? null : defaultColor;
};

/** A soft radial glow in the colour; `filled` also tints the middle (behind an icon). */
export const glowUrl = (color: string, filled: boolean): string =>
  svgDataUrl(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><defs><radialGradient id="g">' +
      (filled
        ? `<stop offset="0" stop-color="${color}" stop-opacity=".55"/><stop offset=".42" stop-color="${color}" stop-opacity=".5"/>`
        : `<stop offset=".38" stop-color="${color}" stop-opacity="0"/><stop offset=".44" stop-color="${color}" stop-opacity=".7"/>`) +
      `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/></svg>`
  );

/** Node ids named by the focus setting: one or several (comma separated) after placeholders were filled. */
export const focusIds = (resolved: string): Set<string> =>
  new Set(
    String(resolved || '')
      .split(',')
      .map(s => s.trim())
      .filter(s => s && !/\$\{|\{\{/.test(s))
  );

// ------------------------------------------------------------------ layers

export interface NodeLayers {
  images: string[];
  widths: string[];
  heights: string[];
  xs: string[];
  ys: string[];
  box: number;
}

/** How much larger than its icon a glowing node is drawn: the halo lies INSIDE the node's box. */
export const GLOW_BOX = 1.9;

/**
 * Background layers of a node in drawing order: glow, icon, badge - all inside the node's own box
 * (cytoscape caches a node as a picture of its box; anything drawn outside it is cut off). A glowing icon
 * node is drawn GLOW_BOX times its icon size with the halo filling the box; `box` tells the caller that
 * factor.
 */
export const nodeLayers = (glow: string | null, icon: string | null, badge: string | null): NodeLayers | null => {
  if (!icon && !badge) return null;
  const box = glow && icon ? GLOW_BOX : 1;
  const l: NodeLayers = { images: [], widths: [], heights: [], xs: [], ys: [], box };
  const pct = (n: number) => `${Math.round(n * 10) / 10}%`;
  const add = (url: string, size: number, x: number, y: number) => {
    l.images.push(url);
    l.widths.push(pct(size));
    l.heights.push(pct(size));
    l.xs.push(pct(x));
    l.ys.push(pct(y));
  };
  if (glow && icon) add(glow, 100, 50, 50);
  const iconSize = 100 / box;
  if (icon) add(icon, iconSize, 50, 50);
  if (badge) {
    // Over the lower-left corner of the icon, a little outside it, never outside the box
    const b = 46 / box;
    const iconLeft = (100 - iconSize) / 2;
    const left = Math.max(0, iconLeft - b * 0.2);
    const top = Math.min(100 - b, 100 - iconLeft - b * 0.8);
    // background-position percentages place the picture like CSS: offset = (box - picture) * p
    add(badge, b, (left / (100 - b)) * 100, (top / (100 - b)) * 100);
  }
  return l;
};

// ------------------------------------------------------------------ edges

/**
 * The colour value of an edge that merged several rows: the one that comes
 * LAST in the mapping's written order wins (write approved, pending, rejected -
 * one rejected row makes the edge a rejected edge). Values outside the mapping only
 * count when nothing mapped.
 */
export const edgeColorValue = (values: string[], order: string[]): string | undefined => {
  let best: string | undefined;
  let rank = -1;
  values.forEach(v => {
    const r = order.indexOf(String(v).toLowerCase());
    if (r > rank) {
      rank = r;
      best = v;
    }
  });
  return best ?? values[0];
};

export const edgeColor = (edge: GraphEdge, colors: Record<string, string>, order: string[], items: MappingItemDto[]): string | undefined => {
  const values = edge.colorValues || [];
  if (values.length === 0) return undefined;
  const listOrder = order.length ? order : items.map(i => String(i.sourceValue || '').toLowerCase());
  const value = edgeColorValue(values, listOrder);
  if (value === undefined) return undefined;
  const inline = safeColor(colors[String(value).toLowerCase()]);
  if (inline) return inline;
  const item = findMappingItem(
    items.filter(i => i.isActive !== false),
    value
  );
  return safeColor(item?.backgroundColor) || safeColor(item?.iconColor) || safeColor(item?.textColor);
};

export type ValueFormat = 'text' | 'number' | 'integer' | 'currency' | 'compact' | 'percent' | 'date' | 'datetime';
const VALUE_FORMATS = new Set<string>(['text', 'number', 'integer', 'currency', 'compact', 'percent', 'date', 'datetime']);

/** A value for a caption or a tooltip, numbers in the UI language's format (uiLocale). */
export const formatValue = (value: unknown, format: string | undefined, currency?: string): string => {
  if (value === null || value === undefined || value === '') return '';
  // A series format text (currency:GBP:0, decimal:1, percent:0 ...) formats like the charts do
  const spec = format && !VALUE_FORMATS.has(format) ? parseFormatSpec(format) : null;
  if (spec) return formatBySpec(value, spec, () => String(value));
  const f = (format || 'text') as ValueFormat;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  const numeric = Number.isFinite(n) && String(value).trim() !== '';
  const locale = uiLocale();
  try {
    switch (f) {
      case 'integer':
        return numeric ? n.toLocaleString(locale, { maximumFractionDigits: 0 }) : String(value);
      case 'number':
        return numeric ? n.toLocaleString(locale, { maximumFractionDigits: 2 }) : String(value);
      case 'compact':
        return numeric ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : String(value);
      case 'percent':
        return numeric ? (n * 100).toLocaleString(locale, { maximumFractionDigits: 1 }) + '%' : String(value);
      case 'currency': {
        if (!numeric) return String(value);
        const code = /^[A-Za-z]{3}$/.test(String(currency || '').trim()) ? String(currency).trim().toUpperCase() : '';
        return code
          ? new Intl.NumberFormat(locale, {
              style: 'currency',
              currency: code,
              currencyDisplay: 'narrowSymbol',
              maximumFractionDigits: n % 1 === 0 ? 0 : 2
            }).format(n)
          : n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      case 'date':
      case 'datetime': {
        const d = new Date(String(value));
        if (Number.isNaN(d.getTime())) return String(value);
        return d.toLocaleString(
          uiDateLocale(),
          f === 'date'
            ? { day: '2-digit', month: '2-digit', year: 'numeric' }
            : { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        );
      }
      default:
        return String(value);
    }
  } catch {
    return String(value);
  }
};

const NUMERIC_FORMATS = new Set(['number', 'integer', 'currency', 'compact', 'percent']);
const NUMERIC_SPECS = new Set(['integer', 'decimal', 'percent', 'percent_raw', 'compact', 'delta', 'currency']);

/**
 * The caption of an edge. Numeric formats show the SUM over the merged rows
 * (aggregate mode: three orders of 50 read "150"); text shows the first row's value.
 */
export const edgeCaption = (edge: GraphEdge, format: string | undefined, currency?: string): string => {
  const numeric = NUMERIC_FORMATS.has(format || '') || NUMERIC_SPECS.has(parseFormatSpec(format)?.kind || '');
  if (numeric && edge.labelSum !== undefined) return formatValue(edge.labelSum, format, currency ?? edge.currency);
  return format && format !== 'text' ? formatValue(edge.label, format, currency ?? edge.currency) : edge.label || '';
};

// ------------------------------------------------------------------ tooltips

export interface TooltipRow {
  label: string;
  value: string;
  copy?: boolean;
}

/**
 * Tooltip lines of a node or an edge. A node seen as a TARGET reads targetField
 * when one is given (source and target columns differ in an edge list).
 */
export const tooltipRows = (
  specs: FieldSpec[],
  data: Record<string, unknown>,
  side: 'source' | 'target' | undefined,
  label: (text: string) => string
): TooltipRow[] =>
  specs
    .map(spec => {
      const field = side === 'target' && spec.targetField ? spec.targetField : spec.field;
      const raw = data?.[field];
      const value = formatValue(raw, spec.format, spec.currency && /^[A-Za-z]{3}$/.test(spec.currency) ? spec.currency : text(data?.[spec.currency || '']));
      return { label: spec.label ? label(spec.label) : field, value, ...(spec.copy === true ? { copy: true } : {}) };
    })
    .filter(row => row.value !== '');

// ------------------------------------------------------------------ viewer switches

export interface ControlSwitch {
  param: string;
  label: string;
  options: { value: string; label: string }[];
}

/**
 * Viewer switches (controlSwitches): each writes a page parameter the page's
 * queries read, e.g. orders current/all. Options are a list or a text
 * "current=Current, all=All".
 */
export const parseSwitches = (raw: unknown): ControlSwitch[] => {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry: any) => {
      const param = text(entry?.param);
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(param)) return [];
      const rawOptions = entry?.options;
      const options = (Array.isArray(rawOptions) ? rawOptions : text(rawOptions).split(','))
        .map((o: any) => {
          if (o && typeof o === 'object') return { value: text(o.value), label: text(o.label) || text(o.value) };
          const [v, ...rest] = text(o).split('=');
          return { value: v.trim(), label: rest.join('=').trim() || v.trim() };
        })
        .filter((o: { value: string }) => o.value !== '');
      return options.length ? [{ param, label: text(entry?.label) || param, options }] : [];
    })
    .slice(0, 8);
};

// ------------------------------------------------------------------ date range

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Days covered by from..to, both included (31.07.-31.07. = 1 day); null when one is missing or reversed. */
export const rangeDays = (from: string, to: string): number | null => {
  const a = parseIso(from);
  const b = parseIso(to);
  if (!a || !b || b < a) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
};

/** The start date that makes `to` and `days` a range (days >= 1). */
export const rangeFrom = (to: string, days: number): string | null => {
  const b = parseIso(to);
  if (!b || !Number.isFinite(days) || days < 1) return null;
  const a = new Date(b);
  a.setDate(a.getDate() - (Math.round(days) - 1));
  return isoDate(a);
};
