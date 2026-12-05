/** Vertical spacing of a key-figure tile: hero row height, gap and height of the delta line, gap above the sparkline. */
export interface BigNumberSpacing {
  heroMinHeight: number;
  deltaGap: number;
  deltaMinHeight: number;
  sparkGap: number;
}

export const ROOMY_SPACING: BigNumberSpacing = { heroMinHeight: 24, deltaGap: 6, deltaMinHeight: 20, sparkGap: 8 };
/** Hero and delta at their text height with 2px gaps: what a short tile (e.g. 118px) needs to keep its sparkline. */
export const TIGHT_SPACING: BigNumberSpacing = { heroMinHeight: 0, deltaGap: 2, deltaMinHeight: 0, sparkGap: 2 };
/** The sparkline height below which the roomy spacing gives way to the tight one. */
const SPARK_COMFORT = 32;

/** The spacing for a tile body of the measured height: tight when the roomy one would squeeze the sparkline. */
export const bigNumberSpacing = (bodyHeight: number, sparkShown: boolean): BigNumberSpacing => {
  if (!sparkShown || bodyHeight <= 0) return ROOMY_SPACING;
  const roomy = ROOMY_SPACING.heroMinHeight + ROOMY_SPACING.deltaGap + ROOMY_SPACING.deltaMinHeight + ROOMY_SPACING.sparkGap;
  return bodyHeight - roomy >= SPARK_COMFORT ? ROOMY_SPACING : TIGHT_SPACING;
};
