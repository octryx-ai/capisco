/**
 * How is a column's type determined when rendering? Order: explicit `format`, then the stored `dataType`,
 * then the type DETECTED from the data, otherwise text.
 */
import { renderHook } from '@testing-library/react';

import { useTableColumns } from '../hooks/useTableColumns';
import type { ColumnConfig } from '../shared/types';

const cell = (column: string, value: any) => ({
  value: value,
  column: { colId: column },
  colDef: { field: column }
});

const formatter = (configs: Record<string, Partial<ColumnConfig>>, detected: Record<string, string> = {}) => {
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'k1', type: 'aggrid', properties: {} } as any,
      editMode: false,
      columns: [],
      setColumns: () => {},
      setColumnDefs: () => {},
      columnDataTypes: detected,
      currentLayout: null,
      getColumnConfigs: () => configs as Record<string, ColumnConfig>,
      getActionSettings: () => ({}) as any,
      setError: () => {}
    })
  );
  return result.current.formatValue;
};

describe('column format on display', () => {
  it('uses the stored dataType', () => {
    const f = formatter({ total: { field: 'total', dataType: 'number', decimals: 2 } });
    expect(f(cell('total', 1234.5))).toBe('1234.50');
  });

  it('uses the DETECTED type when nothing is stored', () => {
    // The column has no stored dataType, so the type comes from the data.
    // The rendering is the same as with a stored type.
    const f = formatter({ total: { field: 'total', decimals: 2 } }, { total: 'number' });
    expect(f(cell('total', 1234.5))).toBe('1234.50');
  });

  it('an explicit format beats both', () => {
    const f = formatter({ total: { field: 'total', format: 'string', dataType: 'number' } }, { total: 'number' });
    expect(f(cell('total', 1234.5))).toBe('1234.5');
  });

  it('without any setting it stays text', () => {
    const f = formatter({ label: { field: 'label' } });
    expect(f(cell('label', 'abc'))).toBe('abc');
  });

  it('empty values stay empty', () => {
    const f = formatter({ total: { field: 'total', dataType: 'number' } });
    expect(f(cell('total', null))).toBe('');
  });

  it('uses each row currency only in the explicitly selected precision mode', () => {
    const f = formatter({
      amount: { field: 'amount', format: 'number', numberPrecision: 'currency', currencyField: 'ccy', numberLocale: 'en-GB', decimals: 7 }
    });
    expect(f({ ...cell('amount', '145638.000'), data: { ccy: 'EUR' } })).toBe('145,638.00');
    expect(f({ ...cell('amount', '145638.000'), data: { ccy: 'JPY' } })).toBe('145,638');
    expect(f({ ...cell('amount', '-12.5'), data: { ccy: 'KWD' } })).toBe('-12.500');
    expect(f({ ...cell('amount', '0.000'), data: { ccy: 'EUR' } })).toBe('0.00');
    expect(f({ ...cell('amount', '12.500'), data: {} })).toBe('12.500');
    expect(f({ ...cell('amount', '9007199254740993'), data: { ccy: 'EUR' } })).toBe('9007199254740993');
    expect(f({ ...cell('amount', '00012'), data: { ccy: 'EUR' } })).toBe('00012');
    const existing = formatter({ amount: { field: 'amount', format: 'number', decimals: 3 } });
    expect(existing(cell('amount', '1.2'))).toBe('1.200');
  });
});
