/**
 * The one answer to "which text colour on this background?", replacing three drifted copies (table, surfaces, charts).
 * It computes the WCAG contrast ratio for both candidate text colours and picks the better one instead of a guessed threshold.
 */

/** The dark text colour. Slightly darker than the earlier #16181d - a pure win. */
export const TEXT_DARK = '#0b0b0b';
/** The light text colour. Pure white instead of the earlier #f9fafb. */
export const TEXT_LIGHT = '#ffffff';

/**
 * Colour to RGB for #rgb, #rrggbb(aa), rgb()/rgba() and the two names the code uses.
 * Anything else (gradients, `transparent`, `currentColor`, other names) cannot be judged.
 */
export const toRgb = (color: string | undefined): [number, number, number] | null => {
  if (!color) return null;
  const c = color.trim().toLowerCase();
  if (c === 'white') return [255, 255, 255];
  if (c === 'black') return [0, 0, 0];
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
  if (short) return [short[1], short[2], short[3]].map((h) => parseInt(h + h, 16)) as [number, number, number];
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c);
  if (long) return [long[1], long[2], long[3]].map((h) => parseInt(h, 16)) as [number, number, number];
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
};

/** Linearise an sRGB channel - the step the BT.601 versions left out. */
const linear = (channel: number): number =>
  channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);

/** Relative luminance per WCAG 2.x. */
export const luminance = (rgb: [number, number, number]): number =>
  0.2126 * linear(rgb[0] / 255) + 0.7152 * linear(rgb[1] / 255) + 0.0722 * linear(rgb[2] / 255);

/**
 * Contrast ratio of two colours, 1 to 21. Returns `null` when either of them
 * cannot be judged - guessing would be worse here than staying silent.
 */
export const contrastRatio = (a: string | undefined, b: string | undefined): number | null => {
  const ra = toRgb(a);
  const rb = toRgb(b);
  if (!ra || !rb) return null;
  const la = luminance(ra);
  const lb = luminance(rb);
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
};

/**
 * The text colour for a background - the one answer to the one question.
 *
 * Returns `undefined` when the background cannot be judged (gradient,
 * `transparent`, colour name): the caller is then better off setting no text
 * colour at all instead of guessing one and thereby overriding the inherited
 * one.
 */
export const textOnBackground = (background: string | undefined): string | undefined => {
  const rgb = toRgb(background);
  if (!rgb) return undefined;
  const l = luminance(rgb);
  const againstDark = (l + 0.05) / (luminance(toRgb(TEXT_DARK)!) + 0.05);
  const againstLight = (luminance(toRgb(TEXT_LIGHT)!) + 0.05) / (l + 0.05);
  return againstDark >= againstLight ? TEXT_DARK : TEXT_LIGHT;
};
