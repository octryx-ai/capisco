import { pivotLongFormat } from '../longFormat';

describe('pivotLongFormat', () => {
  const rows = [
    { dimension: 10, dataset: 'Online', measure: '0.8' },
    { dimension: 10, dataset: 'Offline', measure: '0.2' },
    { dimension: 20, dataset: 'Online', measure: '0.5' },
    { dimension: 20, dataset: 'Offline', measure: '0.5' }
  ];

  it('turns one row per series into one row per x value', () => {
    const { data } = pivotLongFormat(rows, 'dimension', 'dataset', 'measure');
    expect(data).toEqual([
      { dimension: 10, Online: 0.8, 'Offline': 0.2 },
      { dimension: 20, Online: 0.5, 'Offline': 0.5 }
    ]);
  });

  it('keeps the series in order of first appearance', () => {
    const { series } = pivotLongFormat(rows, 'dimension', 'dataset', 'measure');
    expect(series).toEqual(['Online', 'Offline']);
  });

  it('leaves wide format unchanged when no series column is set', () => {
    const wide = [{ month: 'Jan', revenue: 10 }];
    expect(pivotLongFormat(wide, 'month', '', '')).toEqual({ data: wide, series: [] });
  });

  it('falls back to the first column without an xField', () => {
    const { data } = pivotLongFormat(rows, '', 'dataset', 'measure');
    expect(data[0]).toEqual({ dimension: 10, Online: 0.8, 'Offline': 0.2 });
  });

  it('copes with empty data', () => {
    expect(pivotLongFormat([], 'dimension', 'dataset', 'measure')).toEqual({ data: [], series: [] });
  });
});
