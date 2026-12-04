/**
 * The graph styles (graphStyle) decide only how nodes, statuses, flags and edges are drawn: classic (coloured circles,
 * the default), outline (light discs with a type-coloured ring and line glyph), solid (filled muted discs with a white
 * glyph) and card (compact cards for the radial layout). Everything here is free of React and cytoscape (pictures are
 * SVG text), so every rule is tested on its own.
 */
import type { VizTheme } from '../../viz/theme';
import { svgDataUrl } from '../../icons/builtinIcons';

export type GraphStyleName = 'classic' | 'outline' | 'solid' | 'card';
export const GRAPH_STYLES: readonly GraphStyleName[] = ['classic', 'outline', 'solid', 'card'];

/** The style a page asked for; anything unknown (and no value at all) is the classic drawing. */
export const graphStyleName = (raw: unknown): GraphStyleName => {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return (GRAPH_STYLES as readonly string[]).includes(v) ? (v as GraphStyleName) : 'classic';
};

/**
 * styleByNodeCount, e.g. {"card": 25}: a style that is only meant for small
 * pictures gives way above that many nodes. Accepts a JSON object or an object.
 */
export const parseStyleThresholds = (raw: unknown): Partial<Record<GraphStyleName, number>> => {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return {};
    try {
      value = JSON.parse(text);
    } catch {
      return {};
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Partial<Record<GraphStyleName, number>> = {};
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    const style = String(k).trim().toLowerCase();
    const n = Number(v);
    if ((GRAPH_STYLES as readonly string[]).includes(style) && Number.isFinite(n) && n > 0) out[style as GraphStyleName] = Math.floor(n);
  });
  return out;
};

/**
 * The style to draw with for this many nodes: the configured one while it is
 * within its threshold, otherwise the fallback (default outline; outline
 * itself falls back to classic). One step at most - a fallback over its own
 * threshold stays, rather than cascading into a surprise.
 */
export const styleForCount = (
  style: GraphStyleName,
  nodes: number,
  thresholds: Partial<Record<GraphStyleName, number>>,
  fallback?: unknown
): GraphStyleName => {
  const max = thresholds[style];
  if (!max || nodes <= max) return style;
  const wanted = String(fallback ?? '')
    .trim()
    .toLowerCase();
  const next = (GRAPH_STYLES as readonly string[]).includes(wanted) ? (wanted as GraphStyleName) : style === 'outline' ? 'classic' : 'outline';
  return next === style ? style : next;
};

/** The house typeface first; the system stack when a page does not load it. */
export const GRAPH_FONT = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';

/** The application's accent (--apb-primary) for selection and the focus entity. */
export const accentColor = (theme: Pick<VizTheme, 'mode'>): string => (theme.mode === 'dark' ? '#a9c2e6' : '#2f5ba8');

/** Edges that carry no outcome: a quiet neutral line, never a hue. */
export const edgeInk = (theme: Pick<VizTheme, 'mode'>): string => (theme.mode === 'dark' ? '#6b6e75' : '#b4b9c3');

// ------------------------------------------------------------------ colour

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const rgb = (hex: string): [number, number, number] | null => {
  if (!HEX.test(hex)) return null;
  const h =
    hex.length === 4
      ? hex
          .slice(1)
          .split('')
          .map(c => c + c)
          .join('')
      : hex.slice(1);
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const hex = (r: number, g: number, b: number) =>
  '#' +
  [r, g, b]
    .map(v =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('');

const toHsl = ([r, g, b]: [number, number, number]): [number, number, number] => {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
};
const fromHsl = (h: number, s: number, l: number): string => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hex((r + m) * 255, (g + m) * 255, (b + m) * 255);
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Hue of a colour in degrees and its saturation; null for no colour. */
export const hueOf = (color: string): { h: number; s: number } | null => {
  const c = rgb(color);
  if (!c) return null;
  const [h, s] = toHsl(c);
  return { h, s };
};

/**
 * A type colour toned down for lines and glyphs on the surface: saturation
 * capped, lightness in a band that holds 3:1 against the card surface. The
 * palette's slots stay recognisable, they just stop shouting.
 */
export const strokeTone = (color: string, mode: VizTheme['mode']): string => {
  const c = rgb(color);
  if (!c) return mode === 'dark' ? '#b9bcc4' : '#4a5058';
  const [h, s, l] = toHsl(c);
  return mode === 'dark' ? fromHsl(h, Math.min(s, 0.5), clamp(l, 0.6, 0.7)) : fromHsl(h, Math.min(s, 0.48), clamp(l, 0.34, 0.44));
};

/** A type colour as the fill of a disc under a WHITE glyph: muted, and dark enough for the glyph. */
export const fillTone = (color: string, mode: VizTheme['mode']): string => {
  const c = rgb(color);
  if (!c) return '#5b6170';
  const [h, s, l] = toHsl(c);
  return fromHsl(h, Math.min(s, mode === 'dark' ? 0.4 : 0.42), clamp(l, 0.36, mode === 'dark' ? 0.44 : 0.42));
};

// ------------------------------------------------------------------ status

export type StatusLevel = 'critical' | 'warning' | 'good' | 'mark';

const GOOD = /valid|healthy|approv|success|complet|available|\b(ok|okay|good|up|done|passed|running|active)\b/;
const CRITICAL = /fail|reject|error|critical|block|denied|outage|unavailable|\b(severe|down|stopped)\b/;
const WARNING = /warn|delay|degrad|pending|\b(paused|open)\b/;

/**
 * How severe a highlight value is: from its words first (failed, delayed, healthy ...), else from the colour it maps to.
 * The level picks the SHAPE of the status mark, so a status never depends on telling red from green.
 */
export const statusLevel = (value: string, color?: string): StatusLevel => {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  if (GOOD.test(v)) return 'good';
  if (CRITICAL.test(v)) return 'critical';
  if (WARNING.test(v)) return 'warning';
  const hue = color ? hueOf(color) : null;
  if (hue && hue.s > 0.25) {
    if (hue.h >= 340 || hue.h < 18) return 'critical';
    if (hue.h < 58) return 'warning';
    if (hue.h >= 80 && hue.h < 170) return 'good';
  }
  return 'mark';
};

/** The house status colour of a level (mark: the caller's default colour). */
export const statusTone = (level: StatusLevel, theme: Pick<VizTheme, 'status'>, fallback: string): string =>
  level === 'critical' ? theme.status.critical : level === 'warning' ? theme.status.warning : level === 'good' ? theme.status.good : fallback;

const SAFE = (c: string, fallback: string) => (HEX.test(c) ? c : fallback);

/** The status mark: shape AND colour - a disc with "!" (critical), a triangle with "!" */
export const statusMarkSvg = (level: StatusLevel, color: string, surface: string): string => {
  const c = SAFE(color, '#c02f2f');
  const s = SAFE(surface, '#ffffff');
  const bang = '<rect x="9" y="5.2" width="2" height="6.6" rx="1" fill="#fff"/><circle cx="10" cy="14.4" r="1.25" fill="#fff"/>';
  const body =
    level === 'warning'
      ? `<path d="M10 1.6 18.6 17.4H1.4Z" fill="${c}" stroke="${s}" stroke-width="1.6" stroke-linejoin="round"/>` +
        '<rect x="9.1" y="7" width="1.8" height="5.4" rx=".9" fill="#fff"/><circle cx="10" cy="14.6" r="1.1" fill="#fff"/>'
      : level === 'good'
        ? `<circle cx="10" cy="10" r="8.6" fill="${c}" stroke="${s}" stroke-width="1.8"/>` +
          '<path d="M6.2 10.3 8.8 12.9 13.9 7.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
        : level === 'critical'
          ? `<circle cx="10" cy="10" r="8.6" fill="${c}" stroke="${s}" stroke-width="1.8"/>${bang}`
          : `<circle cx="10" cy="10" r="6" fill="${c}" stroke="${s}" stroke-width="2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 20 20">${body}</svg>`;
};

// ------------------------------------------------------------------ flags and chips

/**
 * A flag as a small ROUND chip (never the rectangle): the flag cut to a circle,
 * a hairline in the border colour, a ring in the surface colour so it reads on
 * top of a node. `flagUrl` is the sized data URL of the square flag.
 */
export const roundFlagSvg = (flagUrl: string, surface: string, hairline: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="96" height="96" viewBox="0 0 32 32">' +
  '<defs><clipPath id="f"><circle cx="16" cy="16" r="13"/></clipPath></defs>' +
  `<circle cx="16" cy="16" r="15.5" fill="${SAFE(surface, '#ffffff')}"/>` +
  `<image href="${escapeXml(flagUrl)}" xlink:href="${escapeXml(flagUrl)}" x="3" y="3" width="26" height="26" preserveAspectRatio="xMidYMid slice" clip-path="url(#f)"/>` +
  `<circle cx="16" cy="16" r="13" fill="none" stroke="${SAFE(hairline, '#e8e9ec')}" stroke-width="1"/></svg>`;

export const escapeXml = (s: string) => String(s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]!);

/** A short text badge as a quiet chip: surface, hairline border, muted text (at most 4 characters). */
export const textChipSvg = (value: string, theme: Pick<VizTheme, 'surface' | 'grid' | 'ink'>): string => {
  const label = escapeXml(String(value).slice(0, 4).toUpperCase());
  const width = 12 + label.length * 7.4;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * 4)}" height="72" viewBox="0 0 ${width} 18">` +
    `<rect x=".75" y=".75" width="${width - 1.5}" height="16.5" rx="8.25" fill="${SAFE(theme.surface, '#fff')}" stroke="${SAFE(theme.grid, '#e8e9ec')}" stroke-width="1.5"/>` +
    `<text x="${width / 2}" y="12.6" font-family="IBM Plex Sans, system-ui, -apple-system, Segoe UI, sans-serif" font-size="10" font-weight="600" ` +
    `fill="${SAFE(theme.ink.secondary, '#4a5058')}" text-anchor="middle">${label}</text></svg>`
  );
};

/** The count of a bundle ("+12 other accounts") as a round badge in the type colour (square picture, like a flag chip). */
export const countBadgeSvg = (count: number, color: string, surface: string): string => {
  const label = escapeXml(count > 99 ? '99+' : String(count));
  const size = label.length > 2 ? 8.5 : label.length > 1 ? 10.5 : 12;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32">' +
    `<circle cx="16" cy="16" r="15" fill="${SAFE(surface, '#ffffff')}"/><circle cx="16" cy="16" r="13" fill="${SAFE(color, '#4a5058')}"/>` +
    `<text x="16" y="${16 + size * 0.36}" font-family="IBM Plex Sans, system-ui, -apple-system, Segoe UI, sans-serif" font-size="${size}" font-weight="700" fill="#ffffff" text-anchor="middle">${label}</text></svg>`
  );
};

// ------------------------------------------------------------------ layers (outline / solid)

export interface PresetLayers {
  images: string[];
  widths: string[];
  heights: string[];
  xs: string[];
  ys: string[];
}

/**
 * Background layers of an outline or solid node inside its box (glyph in the middle, chip lower right, status mark
 * upper right), so cytoscape's cached node picture keeps them. A full picture is drawn a little larger than a line
 * glyph; null means no picture.
 */
export const presetLayers = (
  glyph: { url: string; kind: 'glyph' | 'picture' } | null,
  chip: string | null,
  mark: string | null,
  chipIsFlag = true
): PresetLayers | null => {
  if (!glyph && !chip && !mark) return null;
  const l: PresetLayers = { images: [], widths: [], heights: [], xs: [], ys: [] };
  const add = (url: string, w: string, h: string, x: string, y: string) => {
    l.images.push(url);
    l.widths.push(w);
    l.heights.push(h);
    l.xs.push(x);
    l.ys.push(y);
  };
  if (glyph) {
    const size = glyph.kind === 'glyph' ? '50%' : '62%';
    add(glyph.url, size, size, '50%', '50%');
  }
  // background-position percentages place a picture like CSS: 100% = flush with the right/bottom edge
  if (chip) chipIsFlag ? add(chip, '34%', '34%', '100%', '100%') : add(chip, '56%', 'auto', '100%', '100%');
  if (mark) add(mark, '38%', '38%', '100%', '0%');
  return l;
};

// ------------------------------------------------------------------ cards

export interface CardSpec {
  width: number;
  height: number;
  name: string;
  /** Second line: category or type, muted. */
  sub?: string;
  /** Glyph or picture of the icon tile. */
  icon?: { url: string; kind: 'glyph' | 'picture' } | null;
  /** Type colour (already toned) for the icon tile. */
  color: string;
  /** Round flag chip (data URL) and the country code beside it. */
  flag?: string | null;
  code?: string;
  /** Status mark (data URL) at the upper right. */
  mark?: string | null;
  theme: Pick<VizTheme, 'surface' | 'ink' | 'grid' | 'mode'>;
}

/** Characters that fit a width at a font size (an average for proportional sans text). */
const fit = (text: string, px: number, fontSize: number): string => {
  const max = Math.max(3, Math.floor(px / (fontSize * 0.56)));
  return text.length <= max ? text : text.slice(0, max - 1).trimEnd() + '…';
};

/**
 * The content of a card node as one picture: icon tile, name (strong), a muted
 * second line (category, round flag, country code), the status mark. The card
 * itself - surface, border, rounded corners, selection - is cytoscape's own
 * round-rectangle, so selection and focus rings follow its shape.
 */
export const cardSvg = (c: CardSpec): string => {
  const { width: w, height: h, theme } = c;
  const tile = Math.min(28, h - 14);
  const ty = (h - tile) / 2;
  const tx = 8;
  const textX = tx + tile + 9;
  const right = c.mark ? 22 : 10;
  const textW = w - textX - right;
  const font = 'IBM Plex Sans, system-ui, -apple-system, Segoe UI, sans-serif';
  const color = SAFE(c.color, '#4a5058');
  const parts: string[] = [];
  parts.push(`<rect x="${tx}" y="${ty}" width="${tile}" height="${tile}" rx="7" fill="${color}" fill-opacity="${theme.mode === 'dark' ? 0.22 : 0.1}"/>`);
  if (c.icon) {
    const g = c.icon.kind === 'glyph' ? tile * 0.6 : tile * 0.78;
    parts.push(`<image href="${escapeXml(c.icon.url)}" x="${tx + (tile - g) / 2}" y="${ty + (tile - g) / 2}" width="${g}" height="${g}"/>`);
  }
  const twoLines = !!(c.sub || c.code);
  const nameY = twoLines ? h / 2 - 2 : h / 2 + 4.2;
  parts.push(
    `<text x="${textX}" y="${nameY}" font-family="${font}" font-size="12" font-weight="600" fill="${SAFE(theme.ink.primary, '#16181d')}">${escapeXml(fit(c.name, textW, 12))}</text>`
  );
  if (twoLines) {
    const y = h / 2 + 12;
    let x = textX;
    let room = textW;
    if (c.flag) {
      parts.push(`<image href="${escapeXml(c.flag)}" x="${x - 1}" y="${y - 9.5}" width="12" height="12"/>`);
      x += 14;
      room -= 14;
      if (c.code) {
        parts.push(`<text x="${x}" y="${y}" font-family="${font}" font-size="10.5" fill="${SAFE(theme.ink.muted, '#656c7a')}">${escapeXml(c.code)}</text>`);
        x += c.code.length * 6.6 + 4;
        room -= c.code.length * 6.6 + 4;
      }
      if (c.sub)
        parts.push(
          `<text x="${x}" y="${y}" font-family="${font}" font-size="10.5" fill="${SAFE(theme.ink.muted, '#656c7a')}">· ${escapeXml(fit(c.sub, room - 8, 10.5))}</text>`
        );
    } else {
      const sub = [c.sub, c.code].filter(Boolean).join(' · ');
      parts.push(
        `<text x="${x}" y="${y}" font-family="${font}" font-size="10.5" fill="${SAFE(theme.ink.muted, '#656c7a')}">${escapeXml(fit(sub, room, 10.5))}</text>`
      );
    }
  }
  if (c.mark) parts.push(`<image href="${escapeXml(c.mark)}" x="${w - 19}" y="5" width="13" height="13"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;
};

export const cardUrl = (c: CardSpec): string => svgDataUrl(cardSvg(c));

/** Card size at node scale 1: wide enough for a store name, two lines high. */
export const CARD_SIZE = { width: 172, height: 44 } as const;

export { edgeBends, radialRings, radialPositions, STAGGER_FROM } from './graphLayoutGeometry';
export type { RadialItem } from './graphLayoutGeometry';
