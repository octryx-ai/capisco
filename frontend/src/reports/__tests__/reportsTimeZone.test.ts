import { beforeEach, expect, it, vi } from 'vitest';

/** Report parameters and PDF are resolved in the reader's zone: the browser's IANA zone goes along. */
const http = vi.hoisted(() => ({
  requestJson: vi.fn(async () => ({})),
  requestBlob: vi.fn(async () => ({ blob: new Blob(), headers: new Headers() }))
}));
vi.mock('../api/http', () => http);
vi.mock('../../utils/timeZones', () => ({ browserTimeZone: () => 'Pacific/Auckland' }));

import { createPdf, resolveParameters } from '../api/reportsApi';

beforeEach(() => { http.requestJson.mockClear(); http.requestBlob.mockClear(); });

it('parameters/resolve sends the browser time zone', async () => {
  await resolveParameters(5, { from: 'today' } as any, 'de', 'draft');
  expect(http.requestJson).toHaveBeenCalledWith('POST', '/api/reports/5/parameters/resolve',
    { params: { from: 'today' }, language: 'de', version: 'draft', timeZone: 'Pacific/Auckland' });
});

it('pdf sends the browser time zone', async () => {
  await createPdf(5, {} as any, 'en');
  expect(http.requestBlob).toHaveBeenCalledWith('POST', '/api/reports/5/pdf', { params: {}, language: 'en', timeZone: 'Pacific/Auckland' });
});
