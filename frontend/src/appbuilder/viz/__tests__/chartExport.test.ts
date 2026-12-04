import JSZip from 'jszip';
import { columnName, exportFileName, rowsToCsv, rowsToXlsx, sheetXml } from '../chartExport';

const COLS = [{ key: 'day', label: 'Day' }, { key: 'n', label: 'Cancellations; total' }];

describe('chart data export', () => {
  it('writes CSV like the other exports: ";" separated, quoted where needed, numbers raw', () => {
    const csv = rowsToCsv(COLS, [{ day: '2026-10-01', n: 1234.5 }, { day: 'a "b"', n: null }]);
    expect(csv).toBe('Day;"Cancellations; total"\r\n2026-10-01;1234.5\r\n"a ""b""";');
  });

  it('defuses spreadsheet formulas in text cells', () => {
    expect(rowsToCsv([{ key: 'x', label: 'x' }], [{ x: '=HYPERLINK("x")' }, { x: -5 }])).toBe('x\r\n"\'=HYPERLINK(""x"")"\r\n-5');
  });

  it('builds an xlsx with numbers as numbers and text as inline strings', async () => {
    const xml = sheetXml(COLS, [{ day: 'Mo <1>', n: 7 }]);
    expect(xml).toContain('<c r="B2"><v>7</v></c>');
    expect(xml).toContain('<t xml:space="preserve">Mo &lt;1&gt;</t>');
    const blob = await rowsToXlsx(COLS, [{ day: 'x', n: 1 }], 'Cancellations / day');
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml']));
    expect(await zip.file('xl/workbook.xml')!.async('string')).toContain('name="Cancellations   day"');
  });

  it('names columns and files', () => {
    expect([0, 25, 26, 701].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ']);
    expect(exportFileName('Sales: Overview / Week', 'png', new Date('2026-11-04T10:00:00Z'))).toBe('Sales_Overview_Week_2026-11-04.png');
  });
});
