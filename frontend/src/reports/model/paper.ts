import type { Orientation, PaperSettings, PaperSize, RunningBand } from './types';

/** Paper sizes in mm, portrait. */
export const PAPER_SIZES: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  Letter: { width: 215.9, height: 279.4 }
};

export const PAPER_FORMATS: PaperSize[] = ['A4', 'A3', 'Letter'];

/** CSS pixels per millimetre (96 dpi). */
export const PX_PER_MM = 96 / 25.4;

export const mmToPx = (mm: number): number => mm * PX_PER_MM;
export const pxToMm = (px: number): number => px / PX_PER_MM;

export interface PaperBox {
  /** Whole sheet, mm. */
  width: number;
  height: number;
  /** The area inside the margins, mm - the body. Header and footer sit IN the top / bottom margin. */
  innerWidth: number;
  innerHeight: number;
}

export const paperSize = (size: PaperSize, orientation: Orientation): { width: number; height: number } => {
  const base = PAPER_SIZES[size] || PAPER_SIZES.A4;
  return orientation === 'landscape' ? { width: base.height, height: base.width } : { ...base };
};

export const paperBox = (paper: PaperSettings): PaperBox => {
  const { width, height } = paperSize(paper.size, paper.orientation);
  const m = paper.margins;
  return {
    width,
    height,
    innerWidth: Math.max(10, width - m.left - m.right),
    innerHeight: Math.max(10, height - m.top - m.bottom)
  };
};

export const bandUsed = (band: RunningBand | undefined): boolean =>
  !!band && band.height > 0 && (band.left.length + band.center.length + band.right.length) > 0;

/** The band never covers more than its margin: a 14 mm header in a 10 mm margin is drawn 10 mm high. */
export const bandHeight = (band: RunningBand, margin: number): number => Math.max(0, Math.min(band.height, margin));

/** The CSS @page size, e.g. "A4 portrait" (Letter is "letter"). */
export const cssPageSize = (paper: PaperSettings): string =>
  `${paper.size === 'Letter' ? 'letter' : paper.size} ${paper.orientation}`;
