import { describe, it, expect } from 'vitest';
import { paramsFromSearch, searchFromParams, paramsFromForm, formFromParams } from '../params/reportParams';
import { isRenderLocation, renderTicketOf } from '../print/runtime';
import type { ReportParameter } from '../model/types';

const params: ReportParameter[] = [
  { name: 'tenant', type: 'tenant', default: 'user' },
  { name: 'period', type: 'period', default: 'previousMonth' },
  { name: 'top', type: 'number', integer: true },
  { name: 'openOnly', type: 'boolean' },
  { name: 'cutoffDate', type: 'date' },
  { name: 'zone', type: 'select', options: [{ value: 'hold' }, { value: 'review' }] },
  { name: 'note', type: 'text' }
];

describe('print route parameters', () => {
  it('reads ?p.<name>= into request values, typed per parameter', () => {
    const values = paramsFromSearch(params,
      '?p.tenant=7&p.period=2026-10-01..2026-11-01&p.top=10&p.openOnly=true&p.cutoffDate=2026-10-31&p.zone=review&p.note=Q4&rt=abc&lang=de');
    expect(values).toEqual({
      tenant: 7,
      period: { from: '2026-10-01', to: '2026-11-01' },
      top: 10,
      openOnly: true,
      cutoffDate: '2026-10-31',
      zone: 'review',
      note: 'Q4'
    });
  });

  it('leaves out what is not usable, so the default applies (the server decides, never a guess)', () => {
    expect(paramsFromSearch(params,
      '?p.tenant=all&p.period=lastDecade&p.top=2.5&p.openOnly=yes&p.cutoffDate=31.10.2026&p.zone=other&p.unknown=1')).toEqual({});
    expect(paramsFromSearch(params, '?p.period=2026-11-01..2026-10-01')).toEqual({});
    expect(paramsFromSearch(params, '?p.period=previousMonth')).toEqual({ period: 'previousMonth' });
  });

  it('writes values back into the same URL shape', () => {
    const values = { tenant: 7, period: { from: '2026-10-01', to: '2026-11-01' } };
    const search = searchFromParams(values, { lang: 'de' });
    expect(search).toBe('?p.tenant=7&p.period=2026-10-01..2026-11-01&lang=de');
    expect(paramsFromSearch(params, search)).toEqual(values);
  });

  it('round-trips through the parameter form', () => {
    const values = { period: 'last30Days', top: 5 } as const;
    const form = formFromParams(params, values as any);
    expect(form.period).toBe('last30Days');
    expect(form.tenant).toBe('');
    expect(paramsFromForm(params, form)).toEqual(values);
  });

  it('recognises the render mode by the ticket only on the print route', () => {
    expect(renderTicketOf('?rt=eyJhbGciOi.abc-DEF_123')).toBe('eyJhbGciOi.abc-DEF_123');
    expect(renderTicketOf('?rt=short')).toBeNull();
    expect(renderTicketOf('?rt=<script>alert(1)</script>')).toBeNull();
    expect(isRenderLocation({ pathname: '/capisco/reports/812/print', search: '?rt=eyJhbGciOi.abc' })).toBe(true);
    expect(isRenderLocation({ pathname: '/reports/812/print', search: '?p.period=previousMonth' })).toBe(false);
    expect(isRenderLocation({ pathname: '/reports/812/edit', search: '?rt=eyJhbGciOi.abc' })).toBe(false);
  });
});
