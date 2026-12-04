import type { BrandProfile } from '../model/types';

/**
 * The brand form's checks - the same limits the server enforces, so the admin sees the
 * problem at the field instead of a 400 after saving.
 */

export const COLOR = /^#[0-9a-fA-F]{6}$/;
export const COLOR_KEYS = ['primary', 'text', 'heading', 'accent', 'surface', 'border'] as const;
export const MAX_PALETTE = 12;
export const MAX_TEXT = 300;
export const MAX_LOGO_BYTES = 1024 * 1024;
export const MAX_SVG_BYTES = 512 * 1024;
export const LOGO_TYPES = ['image/png', 'image/svg+xml'];

/** Capisco's standard colours (missing colours of a design). */
export const DEFAULT_COLORS = {
  primary: '#2f5ba8',
  text: '#1b2430',
  heading: '#16181d',
  accent: '#c9862e',
  surface: '#eef2f8',
  border: '#d9dee6',
  chartPalette: [] as string[]
};

export type BrandProblems = Record<string, string>;

/** Problem keys -> i18n keys (reports.brand.problem.*). Empty object = valid. */
export const validateBrand = (brand: BrandProfile): BrandProblems => {
  const problems: BrandProblems = {};
  const name = (brand.name || '').trim();
  if (name.length < 1) problems.name = 'nameRequired';
  else if (name.length > 80) problems.name = 'nameTooLong';
  COLOR_KEYS.forEach(key => {
    const value = brand.colors?.[key];
    if (value !== undefined && value !== '' && !COLOR.test(String(value))) problems[`colors.${key}`] = 'colorInvalid';
  });
  const palette = brand.colors?.chartPalette || [];
  if (palette.length > MAX_PALETTE) problems['colors.chartPalette'] = 'paletteTooLong';
  else if (palette.some(c => !COLOR.test(c))) problems['colors.chartPalette'] = 'colorInvalid';
  (['footerText', 'confidentialityText'] as const).forEach(field => {
    const texts = brand[field] || {};
    Object.entries(texts).forEach(([lang, text]) => {
      if (typeof text === 'string' && text.length > MAX_TEXT) problems[`${field}.${lang}`] = 'textTooLong';
    });
  });
  return problems;
};

export type LogoProblem = 'logoType' | 'logoTooLarge' | 'svgTooLarge' | null;

/** PNG or SVG, at most 1 MB (SVG 512 KB). Pixel limits and SVG cleaning stay with the server. */
export const validateLogoFile = (file: { type: string; size: number; name?: string }): LogoProblem => {
  const type = file.type || (file.name?.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : file.name?.toLowerCase().endsWith('.png') ? 'image/png' : '');
  if (!LOGO_TYPES.includes(type)) return 'logoType';
  if (type === 'image/svg+xml' && file.size > MAX_SVG_BYTES) return 'svgTooLarge';
  if (file.size > MAX_LOGO_BYTES) return 'logoTooLarge';
  return null;
};

/** Report designs are maintained by administrators only. */
export const canManageBrands = (roles: unknown): boolean => Array.isArray(roles) && roles.some(r => r === 'ADMIN' || r === 'ROLE_ADMIN');

/** "#2f5ba8, #c8102e" -> list (the palette field). */
export const parsePalette = (text: string): string[] =>
  text
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean);

/** The design's colours with Capisco's standard for whatever is missing. */
export const effectiveColors = (brand: Pick<BrandProfile, 'colors'> | null | undefined) => {
  const colors = brand?.colors || {};
  const pick = (key: (typeof COLOR_KEYS)[number]) => (colors[key] && COLOR.test(colors[key]!) ? colors[key]! : DEFAULT_COLORS[key]);
  return {
    primary: pick('primary'),
    text: pick('text'),
    heading: pick('heading'),
    accent: pick('accent'),
    surface: pick('surface'),
    border: pick('border'),
    chartPalette: (colors.chartPalette || []).filter(c => COLOR.test(c))
  };
};

export const emptyBrand = (): BrandProfile => ({
  name: '',
  tenantId: null,
  colors: {
    primary: DEFAULT_COLORS.primary,
    text: DEFAULT_COLORS.text,
    heading: DEFAULT_COLORS.heading,
    accent: DEFAULT_COLORS.accent,
    surface: DEFAULT_COLORS.surface,
    border: DEFAULT_COLORS.border,
    chartPalette: []
  },
  font: 'ibm-plex-sans',
  headingFont: 'ibm-plex-serif',
  footerText: {},
  confidentialityText: {}
});
