import { describe, it, expect, vi } from 'vitest';
vi.mock('../../utils/timeZones', async (original) => ({ ...(await original<any>()), browserTimeZone: () => 'Europe/Paris' }));

import { bandOnPage, blockContent, localized, totalPages, type RunningContext } from '../pagination/counters';

const t = (key: string, options: Record<string, any> = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name] ?? ''));

const ctx: RunningContext = {
  title: 'Monthly Sales Report',
  language: 'fr',
  generatedAt: '2026-11-01T05:00:00Z',
  definitions: [
    { name: 'tenant', type: 'tenant' },
    { name: 'period', type: 'period' },
    { name: 'comparison', type: 'period' }
  ],
  parameters: {
    tenant: { id: 7, name: 'Example Corp' },
    period: { preset: 'previousMonth', label: 'October 2026' },
    comparison: { preset: 'previousYear', label: '2025' }
  },
  brand: {
    name: 'Example Corp', colors: {},
    footerText: { fr: 'Exemple SA · confidentiel', en: 'Example Ltd · confidential' },
    confidentialityText: { en: 'Confidential – internal use only' },
    logo: { uuid: 'a1', url: '/api/reports/brand-assets/a1', contentType: 'image/png', dataUri: 'data:image/png;base64,AAA' }
  },
  t
};

const text = (block: any, page = { page: 3, pages: 7 }) => {
  const c = blockContent(block, ctx, page);
  return c.kind === 'text' ? c.text : null;
};

describe('header and footer blocks', () => {
  it('counts pages: page x of y by default, page x on request', () => {
    expect(text({ type: 'pageNumber' })).toBe('Page 3 of 7');
    expect(text({ type: 'pageNumber', format: 'pageOfPages' }, { page: 1, pages: 4 })).toBe('Page 1 of 4');
    expect(text({ type: 'pageNumber', format: 'page' })).toBe('Page 3');
  });

  it('shows the title, the period and tenant of the named (or first) parameter', () => {
    expect(text({ type: 'title' })).toBe('Monthly Sales Report');
    expect(text({ type: 'period' })).toBe('October 2026');
    expect(text({ type: 'period', parameter: 'comparison' })).toBe('2025');
    expect(text({ type: 'tenant' })).toBe('Example Corp');
  });

  it('writes the creation time in the browser time zone', () => {
    // 05:00 UTC on 1 November = 06:00 in Paris (CET), the zone the browser reports here
    expect(text({ type: 'generatedAt' })).toBe('Created 01/11/2026 06:00');
    expect(text({ type: 'generatedAt', format: 'date' })).toBe('Created 01/11/2026');
  });

  it('takes legal and confidentiality texts from the design in the report language, falling back to English', () => {
    expect(text({ type: 'legal' })).toBe('Exemple SA · confidentiel');
    expect(text({ type: 'confidentiality' })).toBe('Confidential – internal use only');
    expect(text({ type: 'confidentiality', text: 'Strictly confidential' })).toBe('Strictly confidential');
    expect(localized({ es: 'x' }, 'fr')).toBe('x');
  });

  it('draws logos from the render context data URI', () => {
    const logo = blockContent({ type: 'logo', height: 10 }, ctx, { page: 1, pages: 1 });
    expect(logo).toMatchObject({ kind: 'logo', height: 10 });
    expect(logo.kind === 'logo' && logo.asset?.dataUri).toBe('data:image/png;base64,AAA');
    expect(blockContent({ type: 'logo2' }, ctx, { page: 1, pages: 1 })).toMatchObject({ kind: 'logo', asset: null, height: 8 });
  });

  it('counts a cover as page 1 and never draws header or footer on it', () => {
    expect(totalPages(3, true)).toBe(4);
    expect(totalPages(0, false)).toBe(1);
    expect(bandOnPage(1, true, true)).toBe(false);
    expect(bandOnPage(1, false, false)).toBe(false);
    expect(bandOnPage(1, false, true)).toBe(true);
    expect(bandOnPage(2, true, false)).toBe(true);
  });
});
