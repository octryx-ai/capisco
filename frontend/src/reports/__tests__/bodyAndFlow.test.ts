import { describe, it, expect } from 'vitest';
import type { Container } from '../../appbuilder/types';
import { duplicateBlock, flowOrder, insertBlock, moveBlock, removeBlock } from '../blocks/bodyOps';
import { buildFlow, toPaginateItems } from '../print/flow';
import { tableMeasure } from '../print/measure';
import { defaultReport, normalizeReport } from '../model/defaults';
import { paginate } from '../pagination/paginate';

const comp = (id: string, type = 'text', extra: Record<string, any> = {}) => ({ id, type, content: id, properties: {}, ...extra });
const run = (id: string, ...components: any[]): Container => ({ id, type: 'container', layout: 'report', layoutType: 'full-width', components });
const section = (id: string, ...components: any[]): Container => ({
  id,
  type: 'container',
  layout: 'report',
  layoutType: 'columns',
  columnCount: 2,
  components
});
const keys = (containers: Container[]) => flowOrder(containers).map(e => e.key);

describe('editing the report body', () => {
  const body = [run('r1', comp('a'), comp('b'), comp('c')), section('s1', comp('k1'), comp('k2')), run('r2', comp('d'))];

  it('inserts after the selected block; a section splits the run it lands in', () => {
    expect(keys(insertBlock(body, { component: comp('x') as any }, { containerId: 'r1', componentId: 'a' }))).toEqual(['a', 'x', 'b', 'c', 's1', 'd']);
    const withSection = insertBlock(body, { container: section('s2') }, { containerId: 'r1', componentId: 'a' });
    expect(keys(withSection)).toEqual(['a', 's2', 'b', 'c', 's1', 'd']);
    expect(keys(insertBlock(body, { component: comp('x') as any }, null))).toEqual(['a', 'b', 'c', 's1', 'd', 'x']);
    expect(keys(insertBlock(body, { component: comp('x') as any }, { containerId: 's1' }))).toEqual(['a', 'b', 'c', 's1', 'x', 'd']);
  });

  it('moves blocks in reading order, hopping over sections', () => {
    expect(keys(moveBlock(body, { containerId: 'r1', componentId: 'b' }, -1))).toEqual(['b', 'a', 'c', 's1', 'd']);
    expect(keys(moveBlock(body, { containerId: 'r1', componentId: 'c' }, 1))).toEqual(['a', 'b', 's1', 'c', 'd']);
    expect(keys(moveBlock(body, { containerId: 'r2', componentId: 'd' }, -1))).toEqual(['a', 'b', 'c', 'd', 's1']);
    expect(keys(moveBlock(body, { containerId: 's1' }, -1))).toEqual(['s1', 'a', 'b', 'c', 'd']);
  });

  it('removes and duplicates; an emptied run disappears but the body never becomes empty', () => {
    expect(keys(removeBlock(body, { containerId: 'r2', componentId: 'd' }))).toEqual(['a', 'b', 'c', 's1']);
    const empty = removeBlock([run('r', comp('only'))], { containerId: 'r', componentId: 'only' });
    expect(empty).toHaveLength(1);
    const copy = duplicateBlock(body, { containerId: 'r1', componentId: 'a' });
    expect(flowOrder(copy.containers)).toHaveLength(6);
    expect(flowOrder(copy.containers)[1].key).toBe(copy.copy.componentId);
    expect(copy.copy.componentId).not.toBe('a');
  });
});

describe('from containers to pages', () => {
  it('puts the first section on a cover page and the table of contents first when switched on', () => {
    const report = normalizeReport({ ...defaultReport('T'), firstPage: 'cover', toc: { enabled: true, depth: 2 } });
    const flow = buildFlow([run('cover', comp('title', 'heading')), run('r', comp('h', 'heading', { properties: { level: 'h1' } }), comp('t'))], report, true);
    expect(flow.cover!.map(b => b.key)).toEqual(['title']);
    expect(flow.body.map(b => b.kind)).toEqual(['toc', 'never', 'slice']);
    expect(flow.body[1]).toMatchObject({ headingLevel: 1, inToc: true });
  });

  it('leaves interactive and screen-only blocks out of print, keeps print-only ones', () => {
    const report = defaultReport('T');
    const flow = buildFlow(
      [run('r', comp('btn', 'button'), comp('note', 'text', { print: { showOnlyInPrint: true } }), comp('scr', 'text', { print: { hide: true } }))],
      report,
      true
    );
    expect(flow.body.map(b => b.key)).toEqual(['note']);
  });

  it('keeps a heading with the table after it and repeats the table header (measured sizes)', () => {
    const report = defaultReport('T');
    const containers = [
      run('r', comp('a', 'text'), comp('h', 'heading', { properties: { level: 'h2' } }), comp('tbl', 'aggrid', { properties: { queryName: 'q' } }))
    ];
    const flow = buildFlow(containers, report, true);
    const table = tableMeasure({ count: 60, header: 30, rows: {} }, 20)!;
    const items = toPaginateItems(flow.body, { a: { height: 900, lineHeight: 20 }, h: { height: 40 }, tbl: table }, report, b => b.key);
    const result = paginate(items, { pageHeight: 1000, gap: 10, repeatTableHeader: report.breaks.repeatTableHeader });
    // heading + header + first row (40 + 10 + 30 + 20) do not fit under 900: both move on
    expect(result.pages[0].pieces.map(p => p.id)).toEqual(['a']);
    expect(result.pages[1].pieces.map(p => p.id)).toEqual(['h', 'tbl']);
    const tablePieces = result.pages.flatMap(p => p.pieces.filter(x => x.id === 'tbl'));
    expect(tablePieces.every(p => p.header)).toBe(true);
    // page 2: 1000 - heading 40 - gap 10 - header 30 = 920 px = 46 rows; page 3: header again + the other 14
    expect(tablePieces.map(p => p.rows)).toEqual([
      [0, 46],
      [46, 60]
    ]);
  });

  it('measures a table without rows as one block', () => {
    expect(tableMeasure({ count: 0, total: 64 })).toEqual({ height: 64 });
    expect(tableMeasure({})).toBeNull();
  });
});
