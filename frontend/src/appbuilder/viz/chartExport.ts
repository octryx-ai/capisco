import JSZip from 'jszip';
import { MARKS } from './theme';

/**
 * Chart export: the picture as PNG and the values as CSV or Excel, taken from the table twin with the same columns,
 * order and labels. Numbers stay numbers; the CSV is unformatted with ';' and a BOM like the app's other CSV exports.
 */
export interface ExportColumn {
  key: string;
  label: string;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Text of one cell for CSV/Excel: null and undefined become empty, never "null". */
const cellText = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(cellText).join(' – ');
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
};

const csvCell = (v: unknown, sep: string): string => {
  const text = isNumber(v) ? String(v) : cellText(v);
  // A leading = + - @ would be read as a formula by a spreadsheet (CSV injection)
  const safe = !isNumber(v) && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /["\r\n]/.test(safe) || safe.includes(sep) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const rowsToCsv = (columns: ExportColumn[], rows: Record<string, unknown>[], sep = ';'): string => {
  const head = columns.map(c => csvCell(c.label, sep)).join(sep);
  const body = rows.map(r => columns.map(c => csvCell(r?.[c.key], sep)).join(sep));
  return [head, ...body].join('\r\n');
};

const xml = (text: string): string =>
  text
    // characters XML 1.0 does not allow at all
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** A1 column name for an index (0 -> A, 26 -> AA). */
export const columnName = (index: number): string => {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
};

/** The worksheet XML (exported for the test: the content without the zip). */
export const sheetXml = (columns: ExportColumn[], rows: Record<string, unknown>[]): string => {
  const cell = (ref: string, v: unknown, header = false): string => {
    if (!header && isNumber(v)) return `<c r="${ref}"><v>${v}</v></c>`;
    const text = cellText(v);
    if (text === '') return '';
    return `<c r="${ref}" t="inlineStr"${header ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
  };
  const lines: string[] = [];
  lines.push(`<row r="1">${columns.map((c, i) => cell(`${columnName(i)}1`, c.label, true)).join('')}</row>`);
  rows.forEach((r, ri) => {
    const n = ri + 2;
    lines.push(`<row r="${n}">${columns.map((c, i) => cell(`${columnName(i)}${n}`, r?.[c.key])).join('')}</row>`);
  });
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<sheetData>${lines.join('')}</sheetData></worksheet>`
  );
};

/**
 * A minimal, valid .xlsx (Office Open XML) built with jszip - no spreadsheet
 * library in the bundle for one sheet of a few hundred rows.
 */
export const rowsToXlsx = async (columns: ExportColumn[], rows: Record<string, unknown>[], sheetName = 'Data'): Promise<Blob> => {
  const name = xml(
    (sheetName || 'Data')
      .replace(/[\\/?*[\]:]/g, ' ')
      .slice(0, 31)
      .trim() || 'Data'
  );
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  );
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
  );
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
      '</styleSheet>'
  );
  zip.file('xl/worksheets/sheet1.xml', sheetXml(columns, rows));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};

/** File name from a chart title: letters, digits, - and _, plus the date. */
export const exportFileName = (title: string | undefined, ext: string, now = new Date()): string => {
  const base =
    String(title || 'chart')
      .normalize('NFKD')
      .replace(/[^\w-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'chart';
  return `${base}_${now.toISOString().slice(0, 10)}.${ext}`;
};

export const downloadBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // give the browser the moment it needs to start the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadCsv = (columns: ExportColumn[], rows: Record<string, unknown>[], title?: string): void =>
  downloadBlob(new Blob(['﻿' + rowsToCsv(columns, rows)], { type: 'text/csv;charset=utf-8' }), exportFileName(title, 'csv'));

export const downloadXlsx = async (columns: ExportColumn[], rows: Record<string, unknown>[], title?: string): Promise<void> =>
  downloadBlob(await rowsToXlsx(columns, rows, title), exportFileName(title, 'xlsx'));

export interface PngOptions {
  title?: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
  background: string;
  ink: string;
  inkSecondary: string;
  /** device pixels per CSS pixel (2 = sharp on print and retina) */
  scale?: number;
}

/**
 * Serialises the chart SVG with a background and the frame's title and legend
 * above it - a picture that stands on its own in a slide or an e-mail, in the
 * theme it was taken in.
 */
export const svgMarkup = (svg: SVGSVGElement, background: string): { markup: string; width: number; height: number } => {
  const rect = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || Number(svg.getAttribute('width')) || 600));
  const height = Math.max(1, Math.round(rect.height || Number(svg.getAttribute('height')) || 300));
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  // interaction-only parts are not part of the picture
  clone.querySelectorAll('.recharts-tooltip-cursor, .recharts-brush').forEach(n => n.remove());
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', background);
  clone.insertBefore(bg, clone.firstChild);
  return { markup: new XMLSerializer().serializeToString(clone), width, height };
};

export const svgToPng = (svg: SVGSVGElement, o: PngOptions): Promise<Blob> => {
  const scale = o.scale ?? 2;
  const { markup, width, height } = svgMarkup(svg, o.background);
  const pad = 12;
  const titleH = o.title ? 22 : 0;
  const subH = o.subtitle ? 16 : 0;
  const legendH = o.legend && o.legend.length > 1 ? 20 : 0;
  const top = pad + titleH + subH + legendH + (titleH || subH || legendH ? 6 : 0);
  const totalW = width + pad * 2;
  const totalH = height + top + pad;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(totalW * scale);
      canvas.height = Math.round(totalH * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('no canvas'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = o.background;
      ctx.fillRect(0, 0, totalW, totalH);
      let y = pad;
      ctx.textBaseline = 'top';
      if (o.title) {
        ctx.fillStyle = o.ink;
        ctx.font = `600 14px ${MARKS.fontFamily}`;
        ctx.fillText(o.title, pad, y);
        y += titleH;
      }
      if (o.subtitle) {
        ctx.fillStyle = o.inkSecondary;
        ctx.font = `11px ${MARKS.fontFamily}`;
        ctx.fillText(o.subtitle, pad, y);
        y += subH;
      }
      if (legendH) {
        let x = pad;
        ctx.font = `11px ${MARKS.fontFamily}`;
        (o.legend || []).forEach(e => {
          ctx.fillStyle = e.color;
          ctx.fillRect(x, y + 2, 10, 10);
          ctx.fillStyle = o.inkSecondary;
          ctx.fillText(e.label, x + 16, y + 1);
          x += 16 + ctx.measureText(e.label).width + 14;
        });
      }
      ctx.drawImage(img, pad, top, width, height);
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('png failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('svg could not be drawn'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  });
};
