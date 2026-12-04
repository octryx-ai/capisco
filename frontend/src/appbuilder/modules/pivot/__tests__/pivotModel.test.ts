import {
  buildPivotSql,
  buildPivotTable,
  isValidIdentifier,
  measureAlias,
  pivotToCsv,
  withSubtotals,
  AggFn,
  Measure
} from '../pivotModel';

const M = (field: string, agg: AggFn, extra: Partial<Measure> = {}): Measure => ({ field, agg, ...extra });

describe('Pivot: SQL generation', () => {
  const source = 'SELECT region, channel, amount FROM tickets';

  it('puts GROUP BY over the row and column dimensions', () => {
    const sql = buildPivotSql({
      rows: ['region'],
      cols: ['channel'],
      measures: [M('amount', 'sum')],
      sourceSql: source
    });
    expect(sql).toContain('SELECT "region", "channel", SUM("amount") AS "amount__sum"');
    // Meaning rather than spelling: the assertion is made on what Postgres
    // sees (line comments skipped) and independently of whitespace. This used
    // to assert the single-line form verbatim - and that is exactly what stood
    // in the way of the necessary line break before the bracket.
    expect(sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' '))
      .toContain('FROM ( SELECT region, channel, amount FROM tickets ) AS pivot_base');
    expect(sql).toContain('GROUP BY "region", "channel"');
    expect(sql).toContain('ORDER BY "region", "channel"');
  });

  it('translates every aggregate correctly', () => {
    const sql = buildPivotSql({
      rows: ['region'],
      cols: [],
      measures: [
        M('amount', 'sum'), M('amount', 'avg'), M('id', 'count'),
        M('customer', 'count_distinct'), M('amount', 'min'), M('amount', 'max')
      ],
      sourceSql: source
    });
    expect(sql).toContain('SUM("amount")');
    expect(sql).toContain('AVG("amount")');
    expect(sql).toContain('COUNT("id")');
    expect(sql).toContain('COUNT(DISTINCT "customer")');
    expect(sql).toContain('MIN("amount")');
    expect(sql).toContain('MAX("amount")');
  });

  it('appends a limit when one is set', () => {
    const sql = buildPivotSql({ rows: ['region'], cols: [], measures: [M('amount', 'sum')], sourceSql: source, limit: 500 });
    expect(sql.endsWith('LIMIT 500')).toBe(true);
  });

  it('removes a semicolon of the source so that the subquery stays valid', () => {
    const sql = buildPivotSql({ rows: ['region'], cols: [], measures: [M('amount', 'sum')], sourceSql: 'SELECT * FROM t;' });
    // As above: the statement is "no semicolon in the sub-query", not "this is
    // what the text looks like".
    expect(sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' '))
      .toContain('FROM ( SELECT * FROM t ) AS pivot_base');
  });

  describe('rejects injection attempts in field names', () => {
    const badNames = [
      'region; DROP TABLE tickets',
      'region") , (SELECT pg_sleep(5)) AS x --',
      "region' OR 1=1",
      '1=1',
      'region channel'
    ];

    it.each(badNames)('%s is not a valid field name', (name) => {
      expect(isValidIdentifier(name)).toBe(false);
      expect(() => buildPivotSql({ rows: [name], cols: [], measures: [M('amount', 'sum')], sourceSql: source }))
        .toThrow(/Invalid field name/);
    });

    it('drops empty entries silently - comma lists often have a blank at the end', () => {
      expect(isValidIdentifier('')).toBe(false);
      const sql = buildPivotSql({ rows: ['region', ''], cols: [], measures: [M('amount', 'sum')], sourceSql: source });
      expect(sql).toContain('GROUP BY "region"');
      expect(sql).not.toContain('""');
    });

    it('rejects in measures as well', () => {
      expect(() => buildPivotSql({
        rows: ['region'], cols: [], measures: [M('amount) , (SELECT 1', 'sum')], sourceSql: source
      })).toThrow(/Invalid field name/);
    });

    it('rejects an unknown aggregate', () => {
      expect(() => buildPivotSql({
        rows: ['region'], cols: [], measures: [M('amount', 'median' as AggFn)], sourceSql: source
      })).toThrow(/Unknown aggregate/);
    });
  });

  it('requires a source and at least one measure', () => {
    expect(() => buildPivotSql({ rows: ['a'], cols: [], measures: [], sourceSql: source })).toThrow(/metric is required/);
    expect(() => buildPivotSql({ rows: ['a'], cols: [], measures: [M('x', 'sum')], sourceSql: '  ' })).toThrow(/No data source/);
  });
});

describe('Pivot: cross table', () => {
  const rowsData = [
    { region: 'North', channel: 'Online', amount__sum: 100, id__count: 3 },
    { region: 'North', channel: 'Ship', amount__sum: 40, id__count: 2 },
    { region: 'South', channel: 'Online', amount__sum: 60, id__count: 1 }
  ];
  const measures = [M('amount', 'sum'), M('id', 'count')];
  const config = { rows: ['region'], cols: ['channel'], measures };

  it('pivots rows and columns and fills missing cells with null', () => {
    const t = buildPivotTable(rowsData, config);
    expect(t.colLabels).toEqual(['Online', 'Ship']);
    expect(t.rows.map((r) => r.key[0])).toEqual(['North', 'South']);

    const south = t.rows.find((r) => r.key[0] === 'South')!;
    expect(south.cells['Online'].values['amount__sum']).toBe(60);
    // South/Ship does not occur in the data
    expect(south.cells['Ship'].values['amount__sum']).toBeNull();
  });

  it('computes row totals, column totals and the grand total', () => {
    const t = buildPivotTable(rowsData, config);
    const north = t.rows.find((r) => r.key[0] === 'North')!;
    expect(north.total.values['amount__sum']).toBe(140);
    expect(t.columnTotals['Online'].values['amount__sum']).toBe(160);
    expect(t.columnTotals['Ship'].values['amount__sum']).toBe(40);
    expect(t.grandTotal.values['amount__sum']).toBe(200);
    expect(t.grandTotal.values['id__count']).toBe(6);
  });

  it('does NOT add averages but averages the group values', () => {
    const data = [
      { region: 'North', channel: 'Online', priority__avg: 100 },
      { region: 'North', channel: 'Ship', priority__avg: 60 },
      { region: 'South', channel: 'Online', priority__avg: 20 }
    ];
    const t = buildPivotTable(data, { rows: ['region'], cols: ['channel'], measures: [M('priority', 'avg')] });

    const north = t.rows.find((r) => r.key[0] === 'North')!;
    // 100 and 60 -> 80, not 160
    expect(north.total.values['priority__avg']).toBe(80);
    // Column Online: 100 and 20 -> 60
    expect(t.columnTotals['Online'].values['priority__avg']).toBe(60);
    // Grand total: the average of all three cells
    expect(t.grandTotal.values['priority__avg']).toBeCloseTo(60, 6);
  });

  it('averages in subtotals too when the aggregate is an average', () => {
    const rowFields = ['country', 'region'];
    const data = [
      { country: 'US', region: 'North', channel: 'Online', score__avg: 80 },
      { country: 'US', region: 'South', channel: 'Online', score__avg: 40 }
    ];
    const t = buildPivotTable(data, { rows: rowFields, cols: ['channel'], measures: [M('score', 'avg')] });
    const group = withSubtotals(t, rowFields).find((r) => r.isGroup)!;
    expect(group.cells['Online'].values['score__avg']).toBe(60);
  });

  it('uses minimum and maximum instead of addition when the aggregate asks for it', () => {
    const data = [
      { region: 'North', channel: 'Online', amount__min: 5 },
      { region: 'North', channel: 'Ship', amount__min: 2 }
    ];
    const t = buildPivotTable(data, { rows: ['region'], cols: ['channel'], measures: [M('amount', 'min')] });
    expect(t.rows[0].total.values['amount__min']).toBe(2);
    expect(t.grandTotal.values['amount__min']).toBe(2);
  });

  it('works without a column dimension', () => {
    const t = buildPivotTable(
      [{ region: 'North', amount__sum: 10 }, { region: 'South', amount__sum: 20 }],
      { rows: ['region'], cols: [], measures: [M('amount', 'sum')] }
    );
    expect(t.colKeys).toHaveLength(0);
    expect(t.rows[0].cells[''].values['amount__sum']).toBe(10);
    expect(t.grandTotal.values['amount__sum']).toBe(30);
  });

  it('produces subtotals for multi-level rows', () => {
    const data = [
      { country: 'CA', region: 'North', channel: 'Online', amount__sum: 10 },
      { country: 'CA', region: 'South', channel: 'Online', amount__sum: 20 },
      { country: 'DE', region: 'West', channel: 'Online', amount__sum: 5 }
    ];
    const rowFields = ['country', 'region'];
    const t = buildPivotTable(data, { rows: rowFields, cols: ['channel'], measures: [M('amount', 'sum')] });
    const withSums = withSubtotals(t, rowFields);

    const groups = withSums.filter((r) => r.isGroup);
    expect(groups).toHaveLength(2);
    expect(groups[0].cells['Online'].values['amount__sum']).toBe(30); // CA
    expect(groups[1].cells['Online'].values['amount__sum']).toBe(5);  // DE
    // The data rows are preserved
    expect(withSums.filter((r) => !r.isGroup)).toHaveLength(3);
  });

  it('returns stable alias names for measures', () => {
    expect(measureAlias(M('amount', 'sum'))).toBe('amount__sum');
    expect(measureAlias(M('customer', 'count_distinct'))).toBe('customer__count_distinct');
  });
});

describe('Pivot: CSV output', () => {
  it('writes header, values and the total column separated by semicolons', () => {
    const measures = [M('amount', 'sum', { label: 'Amount' })];
    const t = buildPivotTable(
      [{ region: 'North', channel: 'Online', amount__sum: 100 }],
      { rows: ['region'], cols: ['channel'], measures }
    );
    const csv = pivotToCsv(t, ['region'], t.rows);
    const [head, first] = csv.split('\n');
    expect(head).toBe('region;Online Amount;Total Amount');
    expect(first).toBe('North;100;100');
  });

  it('escapes semicolons and quotes inside values', () => {
    const measures = [M('amount', 'sum')];
    const t = buildPivotTable(
      [{ region: 'A;B"C', channel: 'x', amount__sum: 1 }],
      { rows: ['region'], cols: ['channel'], measures }
    );
    const csv = pivotToCsv(t, ['region'], t.rows);
    expect(csv.split('\n')[1]).toContain('"A;B""C"');
  });
});
