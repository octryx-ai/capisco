import type { CSSProperties } from 'react';
import type { BrandFont, BrandProfile } from '../model/types';
import { effectiveColors } from '../brand/brandValidation';
import { fontFamily } from '../api/brandApi';

/**
 * The report design as CSS variables on the paper: --report-primary, --report-text,
 * --report-heading, --report-accent, --report-surface, --report-border, --report-font, --report-heading-font.
 * The App Builder tokens the widgets read are pinned to light values inside the paper: paper stays white in a dark
 * application.
 */
export const brandVars = (brand: BrandProfile | null | undefined, fonts?: BrandFont[]): CSSProperties => {
  const c = effectiveColors(brand);
  const font = fontFamily(brand?.font || 'ibm-plex-sans', fonts);
  const headingFont = fontFamily(brand?.headingFont || brand?.font || 'ibm-plex-serif', fonts);
  return {
    '--report-primary': c.primary,
    '--report-text': c.text,
    '--report-heading': c.heading,
    '--report-accent': c.accent,
    '--report-surface': c.surface,
    '--report-border': c.border,
    '--report-font': font,
    '--report-heading-font': headingFont
  } as CSSProperties;
};

/** The series colours the charts on the paper take: the design's palette, else the charts' own. */
export const brandPalette = (brand: BrandProfile | null | undefined): string[] | undefined => {
  const palette = effectiveColors(brand).chartPalette;
  return palette.length > 0 ? palette : undefined;
};
