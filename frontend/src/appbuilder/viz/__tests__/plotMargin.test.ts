import { MARKS, PLOT_MARGIN, plotMargin, textWidth } from '../theme';

/**
 * The right plot margin is computed from the widest direct label. These tests pin down the calculation, above all
 * the cases nobody measures on screen.
 */

/** Right margin of the score pages: widest label measured at 127.6px. */
const SCORE_LABEL = 127.61;
/** Their right-hand axis band: 60px of numbers + an 18px title strip. */
const SCORE_BAND = 60 + MARKS.axisTitleSpace;

describe('plotMargin - automatic', () => {
  it('without content the base values stay', () => {
    expect(plotMargin()).toEqual(PLOT_MARGIN.base);
  });

  it('without direct labelling the right margin stays the base number', () => {
    expect(plotMargin({ labelWidth: 0, rightBand: SCORE_BAND }).right).toBe(PLOT_MARGIN.base.right);
  });

  it('the score pages keep their existing 64px on the right', () => {
    // The proof that the automatic calculation matches the previous picture:
    // 8px gap + 128px text + 6px slack - 78px axis band = 64.
    expect(plotMargin({ labelWidth: SCORE_LABEL, rightBand: SCORE_BAND }).right).toBe(64);
  });

  it('with a second axis the margin grows by exactly that band', () => {
    // This is the case where the fixed 64 would have cut text off.
    const without = plotMargin({ labelWidth: SCORE_LABEL }).right;
    expect(without).toBe(64 + SCORE_BAND);
    expect(without).toBeGreaterThan(64);
  });

  it('a short name needs only its own width', () => {
    // "All" misst 13px: 8px Abstand + 13px Text + 6px Luft.
    expect(plotMargin({ labelWidth: 13 }).right).toBe(27);
  });

  it('one runaway label does not eat up the plotting area', () => {
    expect(plotMargin({ labelWidth: 900 }).right).toBe(PLOT_MARGIN.autoMax);
  });

  it('axis titles inside the band cost no extra margin', () => {
    // This is how it works today: XAxis.height/YAxis.width hold the title
    // strip themselves, the margin must not book it twice.
    const r = plotMargin({
      titleBelow: true, titleLeft: true,
      titleBandBelow: MARKS.axisTitleSpace, titleBandLeft: MARKS.axisTitleSpace
    });
    expect(r.bottom).toBe(PLOT_MARGIN.base.bottom);
    expect(r.left).toBe(PLOT_MARGIN.base.left);
  });

  it('when the band does not carry the title, the margin takes the strip', () => {
    const r = plotMargin({ titleBelow: true, titleLeft: true });
    expect(r.bottom).toBe(PLOT_MARGIN.base.bottom + MARKS.axisTitleSpace);
    expect(r.left).toBe(PLOT_MARGIN.base.left + MARKS.axisTitleSpace);
  });

  it('without axis titles the bottom and left stay as they were', () => {
    const r = plotMargin({ titleBelow: false, titleLeft: false, titleBandBelow: 0 });
    expect(r.bottom).toBe(PLOT_MARGIN.base.bottom);
    expect(r.left).toBe(PLOT_MARGIN.base.left);
  });

  it('the pie uses base values of its own', () => {
    expect(plotMargin({ base: PLOT_MARGIN.circleBase })).toEqual(PLOT_MARGIN.circleBase);
  });
});

describe('plotMargin - user setting', () => {
  it('a setting overrides the automatic calculation', () => {
    const r = plotMargin({ labelWidth: SCORE_LABEL, override: { right: '120', top: 0 } });
    expect(r.right).toBe(120);
    expect(r.top).toBe(0);
  });

  it('empty fields change nothing - the normal case is "nothing entered"', () => {
    const auto = plotMargin({ labelWidth: SCORE_LABEL, rightBand: SCORE_BAND });
    const withEmpty = plotMargin({
      labelWidth: SCORE_LABEL, rightBand: SCORE_BAND,
      override: { top: '', right: '  ', bottom: undefined, left: '' }
    });
    expect(withEmpty).toEqual(auto);
  });

  it('unreadable or negative settings fall back to the automatic calculation', () => {
    const r = plotMargin({ override: { top: 'viel', right: '-20', bottom: 'NaN', left: '12,5' } });
    expect(r).toEqual(PLOT_MARGIN.base);
  });

  it('fractions are rounded to whole pixels', () => {
    expect(plotMargin({ override: { left: '12.4' } }).left).toBe(12);
    expect(plotMargin({ override: { left: '12.6' } }).left).toBe(13);
  });

  it('a 0 is a setting, not an empty field', () => {
    expect(plotMargin({ labelWidth: SCORE_LABEL, override: { right: '0' } }).right).toBe(0);
  });
});

describe('textWidth', () => {
  it('empty text needs no room', () => {
    expect(textWidth('')).toBe(0);
  });

  it('longer text is wider', () => {
    expect(textWidth('No Return (Not Shipped)')).toBeGreaterThan(textWidth('All'));
  });

  it('the estimate without a canvas errs on the large side rather than the small', () => {
    // jsdom does not measure; then the estimate applies. It must not fall
    // below the real value (127.6px for 23 characters) - too little margin
    // cuts text off, too much only costs a few pixels of plot area.
    expect(textWidth('No Return (Not Shipped)')).toBeGreaterThanOrEqual(127.61);
  });
});
