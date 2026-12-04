import { parseChartOptions, parseReferenceLines, parseReferenceAreas, parseBands, parseSeriesStyles, parseAngle } from '../chartOptions';

/**
 * The parity options of the chart widget: an unset (or unreadable) property is
 * the old rendering. These tests protect that promise for existing pages.
 */
describe('parseChartOptions', () => {
  it('reads nothing set as the previous rendering', () => {
    const o = parseChartOptions({ chartType: 'bar', xField: 'x', yFields: 'a' });
    expect(o).toMatchObject({
      orientation: 'vertical', stackMode: 'none', donut: false, yScale: 'linear', xSort: '', xLabelAngle: 0,
      valueLabels: 'none', zoom: 'none', tooltipSort: 'none', tooltipTotal: false, stableColors: false,
      bands: [], bandsAuto: false, referenceLines: [], referenceAreas: [], events: null, eventColumn: '',
      exportMenu: false, pointClick: '', seriesFormats: {}, seriesStyles: {}
    });
    expect(o.yMin).toBeUndefined();
    expect(o.yMax).toBeUndefined();
  });

  it('keeps the old stacked switch as on/off and stackMode as the form', () => {
    expect(parseChartOptions({ stacked: 'true' }).stackMode).toBe('normal');
    expect(parseChartOptions({ stacked: 'true', stackMode: 'expand' }).stackMode).toBe('expand');
    expect(parseChartOptions({ stackMode: 'stream' }).stackMode).toBe('stream');
    // switched off in the panel: no stack whatever the form says
    expect(parseChartOptions({ stacked: 'false', stackMode: 'expand' }).stackMode).toBe('none');
    expect(parseChartOptions({ stacked: 'true', stackMode: 'bogus' }).stackMode).toBe('normal');
  });

  it('falls back on unknown enum values instead of guessing', () => {
    const o = parseChartOptions({ orientation: 'diagonal', yScale: 'sqrt', zoom: 'pinch', valueLabels: 'some', pointClick: 'open' });
    expect(o).toMatchObject({ orientation: 'vertical', yScale: 'linear', zoom: 'none', valueLabels: 'none', pointClick: '' });
  });

  it('reads bounds, angle, toggles and events', () => {
    const o = parseChartOptions({ yMin: '0', yMax: ' 1.5 ', y2Max: 'x', xLabelAngle: '-45', tooltipTotal: 'true', exportMenu: 'true',
      colorScheme: 'stable', pieVariant: 'donut', eventsQuery: 'incidents', eventsEndField: 'until' });
    expect(o.yMin).toBe(0);
    expect(o.yMax).toBe(1.5);
    expect(o.y2Max).toBeUndefined();
    expect(o.xLabelAngle).toBe(-45);
    expect(o).toMatchObject({ tooltipTotal: true, exportMenu: true, stableColors: true, donut: true });
    expect(o.events).toEqual({ query: 'incidents', timeField: 'time', labelField: 'label', endField: 'until', toneField: '' });
    expect(parseAngle('-200')).toBe(-90);
    expect(parseAngle('')).toBe(0);
  });

  it('reads reference lines: values, columns, x lines; drops the unusable', () => {
    const lines = parseReferenceLines(JSON.stringify([
      { value: 0.8, label: 'Limit', tone: 'critical' },
      { axis: 'y2', value: '12' },
      { field: 'limit_col', tone: 'warning' },
      { axis: 'x', value: '2026-10-19T00:00:00', label: 'Go-live' },
      { axis: 'y', value: 'not a number' },
      { label: 'nothing' }
    ]));
    expect(lines).toEqual([
      { axis: 'y', value: 0.8, field: undefined, label: 'Limit', tone: 'critical' },
      { axis: 'y2', value: 12, field: undefined, label: undefined, tone: 'neutral' },
      { axis: 'y', value: undefined, field: 'limit_col', label: undefined, tone: 'warning' },
      { axis: 'x', value: '2026-10-19T00:00:00', field: undefined, label: 'Go-live', tone: 'neutral' }
    ]);
    expect(parseReferenceLines('{not json')).toEqual([]);
  });

  it('reads reference areas, bands and series styles', () => {
    expect(parseReferenceAreas('[{"axis":"x","from":"2026-10-25","to":"2026-10-27","label":"Lake delay"},{"axis":"y","from":"a"}]'))
      .toEqual([{ axis: 'x', from: '2026-10-25', to: '2026-10-27', label: 'Lake delay', tone: 'neutral' }]);
    expect(parseBands('auto')).toEqual({ bands: [], auto: true });
    expect(parseBands('[{"low":"lo","high":"hi","series":"returns"},{"low":"lo"}]').bands)
      .toEqual([{ low: 'lo', high: 'hi', series: 'returns', label: undefined, color: undefined }]);
    expect(parseSeriesStyles('{"prev":{"dash":true},"rate":{"mark":"step"},"x":{"mark":"pie"}}'))
      .toEqual({ prev: { dash: true }, rate: { mark: 'step' } });
  });
});
