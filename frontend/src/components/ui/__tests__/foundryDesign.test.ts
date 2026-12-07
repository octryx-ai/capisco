import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Capisco has one design (Foundry style, see docs/design.md): PageHeader, CxTableCard, CxIconButton, CxBadge,
 * CxCard, CxEmpty, CxButton and CxDialog with CxField. The old primitives are gone and may not come back.
 */
const UI = join(__dirname, '..');
const SRC = join(UI, '..', '..');
const GONE = ['Table', 'Status', 'Field', 'Button', 'Dialog'];
const OLD_NAMES = ['Table', 'TBody', 'THead', 'TH', 'TD', 'TR', 'RowTitle', 'Status', 'Code', 'Toolbar', 'Field', 'Input',
  'EmptyState', 'Panel', 'Button', 'Dialog'];
const OLD_IMPORT = new RegExp(
  `import\\s*\\{([^}]*)\\}\\s*from\\s*'[^']*/ui(?:/index)?'|from\\s*'[^']*/ui/(${GONE.join('|')})'|import\\s+\\w+\\s+from\\s*'[^']*/ui/(${GONE.join('|')})'`,
  'g');

const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sources(path);
  return /\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
});

describe('one design', () => {
  it('the old primitives do not exist any more', () => {
    expect(GONE.filter(name => ['.jsx', '.tsx', '.js', '.ts'].some(ext => existsSync(join(UI, name + ext))))).toEqual([]);
  });

  it('no file imports an old primitive from the ui folder', () => {
    const offenders: string[] = [];
    for (const path of sources(SRC)) {
      const text = readFileSync(path, 'utf8');
      for (const match of text.matchAll(OLD_IMPORT)) {
        const named = (match[1] || '').split(',').map(n => n.trim().split(/\s+as\s+/)[0]).filter(Boolean);
        if (match[2] || match[3] || named.some(n => OLD_NAMES.includes(n))) offenders.push(relative(SRC, path));
      }
    }
    expect(offenders).toEqual([]);
  });
});
