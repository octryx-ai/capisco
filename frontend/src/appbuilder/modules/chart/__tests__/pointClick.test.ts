import { buildPointDetail, CHART_POINT_EVENT, dispatchPoint } from '../pointClick';

const base = { componentId: 'c1', pageId: 9, queryName: 'chartErrors', intent: 'drill' as const, chartType: 'bar', xKey: 'day' };

describe('chart point event (contract v1)', () => {
  it('wide format: x of the row, no groups, value of the clicked series', () => {
    const d = buildPointDetail({ ...base, row: { day: '2026-11-01T00:00:00', returns: 12, amount: 3 },
      series: { key: 'returns', label: 'Returns', axis: 'left' } });
    expect(d).toEqual({
      version: 1, componentId: 'c1', pageId: 9, queryName: 'chartErrors', intent: 'drill', chartType: 'bar',
      point: { x: '2026-11-01T00:00:00', groups: {} },
      series: { key: 'returns', label: 'Returns', axis: 'left' }, value: 12,
      row: { day: '2026-11-01T00:00:00', returns: 12, amount: 3 }
    });
  });

  it('long format: the series value is the group of the drill point; pivot helper keys stay out', () => {
    const d = buildPointDetail({ ...base, seriesField: 'tenant_alias', row: { day: 'd', BETA: 4, 'BETA\u001ferrors__band_lo': 1 },
      series: { key: 'Acme', label: 'Acme', axis: 'left' } });
    expect(d.point).toEqual({ x: 'd', groups: { tenant_alias: 'Acme' } });
    expect(d.row).toEqual({ day: 'd', BETA: 4 });
  });

  it('the client-side "Other" bundle names what it sums instead of a group', () => {
    const d = buildPointDetail({ ...base, seriesField: 's', otherKey: '__other__', bundled: ['x9', 'x10'], row: { day: 'd', __other__: 5 },
      series: { key: '__other__', label: 'Other', axis: 'left' } });
    expect(d.point.groups).toEqual({});
    expect(d.bundled).toEqual(['x9', 'x10']);
  });

  it('pie: the slice value is the x', () => {
    expect(buildPointDetail({ ...base, chartType: 'pie', row: { decision: 'URGENT', n: 3 }, x: 'URGENT', series: null }).point.x).toBe('URGENT');
  });

  it('is dispatched on the document', () => {
    const seen: any[] = [];
    const on = (e: Event) => seen.push((e as CustomEvent).detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    dispatchPoint(buildPointDetail({ ...base, row: { day: 'd', a: 1 }, series: null }));
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen).toHaveLength(1);
    expect(seen[0].value).toBeNull();
  });
});
