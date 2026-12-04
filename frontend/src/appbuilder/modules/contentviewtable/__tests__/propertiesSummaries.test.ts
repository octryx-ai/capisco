import {
  appearanceSummary,
  columnLayoutSummary,
  concatenationSummary,
  copySummary,
  formattingSummary,
  headerSummary,
  linkSummary,
  rowBasicsSummary,
  rowsSummary,
  tileButtonsSummary,
  titleSummary,
  variablesSummary
} from '../properties/contentViewTableSummaries';
import { parseStyle } from '../contentViewTablePresentation';
import type { TableRow } from '../types';

const t = (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(options[name] ?? ''));
const row = (over: Partial<TableRow> = {}): TableRow => ({
  id: 'r',
  label: 'Amount',
  variables: [{ id: 'v', name: 'amount', valueType: 'number' }],
  formatting: {},
  ...over
});

describe('content-view table section summaries', () => {
  it('names the title the viewer sees, or says it is hidden', () => {
    expect(titleSummary(parseStyle(JSON.stringify({ tableTitle: 'Enrichments', titleIcon: 'Globe' })), t)).toBe('Enrichments · Globe');
    expect(titleSummary(parseStyle(JSON.stringify({ tableTitle: 'X', showTitle: false })), t)).toBe('Title hidden');
    expect(titleSummary(parseStyle(undefined), t)).toBe('No title');
  });

  it('counts rows and mentions columns only when there are several', () => {
    expect(rowsSummary([row(), row({ id: 's' })], parseStyle(undefined), t)).toBe('2 rows');
    expect(rowsSummary([row()], parseStyle(JSON.stringify({ columns: 3 })), t)).toBe('1 rows · 3 columns');
  });

  it('summarises look, header, layout and tile buttons from the stored settings', () => {
    const style = parseStyle(
      JSON.stringify({ fontSize: '12px', maxHeight: '300px', columns: 2, labelColumnPercent: 40, columnGroups: [{ label: 'A', span: 2 }] })
    );
    expect(appearanceSummary('theme', style, t)).toBe('Shared detail-table style · 12px · max. 300px');
    expect(headerSummary(style, t)).toBe('Field / Value');
    expect(headerSummary({ ...style, showHeader: false }, t)).toBe('Hidden');
    expect(headerSummary({ ...style, headerFormatMode: 'custom', labelHeaderTitle: 'Attribute', valueHeaderTitle: 'Content' }, t)).toBe('Attribute / Content');
    expect(columnLayoutSummary(style, t)).toBe('2 columns · label 40 % · 1 groups');
    expect(tileButtonsSummary({ refreshable: true, exportable: true, exportSeparator: ',' }, t)).toBe('Refresh · CSV (,)');
    expect(tileButtonsSummary({}, t)).toBe('None');
  });

  it('summarises a row in the dialog: basics, values, joining, link, copy, formatting', () => {
    const full = row({
      column: 1,
      tooltip: 'From order',
      copyable: true,
      icon: 'Globe',
      variables: [
        { id: 'a', name: 'amount', valueType: 'number' },
        { id: 'b', name: 'currency', valueType: 'text' }
      ],
      concatenation: {
        separator: ' / ',
        link: { enabled: true, linkType: 'page', pageId: 12, urlTemplate: '', params: { id: 'amount' } },
        copy: { enabled: true }
      },
      formatting: { bold: true, alignment: 'right', number: { decimals: 0 } }
    });
    expect(rowBasicsSummary(full, t)).toBe('Column 2 · Globe · Tooltip · Copy');
    expect(variablesSummary(full, t)).toBe('amount, currency (Number)');
    expect(concatenationSummary(full, t)).toBe('separated by " / "');
    expect(linkSummary(full, t)).toBe('Page #12 · 1 parameters');
    expect(copySummary(full, t)).toBe('Copy');
    expect(formattingSummary(full, t)).toBe('Bold · Right · 0 decimals');
    expect(linkSummary(row(), t)).toBe('Off');
    expect(concatenationSummary(row(), t)).toBe('One value');
    expect(formattingSummary(row(), t)).toBe('Default');
    expect(variablesSummary(row({ variables: [] }), t)).toBe('No variables');
  });
});
