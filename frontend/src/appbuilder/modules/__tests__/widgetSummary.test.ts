/**
 * Automatic summary captions are opt-in: the helper reads the stored flag, and every widget that hands an automatic
 * summary to its frame also offers the switch in the panel (autoSummary), so no caption is unreachable.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { optionalCaption, showSummary } from '../widgetSummary';

(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import '../index';
import { getAllComponentModules } from '../registry';

const modulesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const filesOf = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : filesOf(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });

it('reads showSummary as a real or string boolean and is off otherwise', () => {
  expect(showSummary({ showSummary: true })).toBe(true);
  expect(showSummary({ showSummary: 'true' })).toBe(true);
  expect(showSummary({})).toBe(false);
  expect(showSummary({ showSummary: 'false' })).toBe(false);
  expect(showSummary(undefined)).toBe(false);
});

it('treats a blank author caption as no caption', () => {
  expect(optionalCaption('  ')).toBeUndefined();
  expect(optionalCaption(undefined)).toBeUndefined();
  expect(optionalCaption(' Last 30 days ')).toBe('Last 30 days');
});

it('every widget that passes an automatic summary to its frame offers the panel switch', () => {
  const flagged = new Set(getAllComponentModules().filter(m => m.autoSummary).map(m => m.type));
  const printing = fs
    .readdirSync(modulesDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== '__tests__')
    .filter(entry => filesOf(path.join(modulesDir, entry.name)).some(file => /showSummary[=(]/.test(fs.readFileSync(file, 'utf8'))))
    .map(entry => entry.name);
  // hierarchy and vizkit are shared building blocks; partition/sunburst and the chart family carry the flag
  const shared = new Set(['hierarchy', 'vizkit']);
  const missing = printing.filter(dir => !shared.has(dir) && !flagged.has(dir));
  expect(missing).toEqual([]);
  expect(flagged.size).toBeGreaterThanOrEqual(26);
});
