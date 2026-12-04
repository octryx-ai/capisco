import { describe, it, expect } from 'vitest';
import { paginate, type FlowItem } from '../pagination/paginate';

const block = (id: string, height: number, extra: Partial<FlowItem> = {}): FlowItem => ({ id, kind: 'block', height, ...extra } as FlowItem);
const ids = (result: ReturnType<typeof paginate>) => result.pages.map(p => p.pieces.map(x => x.id));

describe('report pagination', () => {
  it('fills a page and starts the next one with the block that does not fit', () => {
    const r = paginate([block('a', 400), block('b', 400), block('c', 400)], { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a', 'b'], ['c']]);
  });

  it('counts the gap between blocks but not at the top of a page', () => {
    const r = paginate([block('a', 496), block('b', 496)], { pageHeight: 1000, gap: 10 });
    expect(ids(r)).toEqual([['a'], ['b']]);
    expect(r.pages[1].used).toBe(496);
    expect(ids(paginate([block('a', 495), block('b', 495)], { pageHeight: 1000, gap: 10 }))).toEqual([['a', 'b']]);
  });

  it('a page break starts a new page; a break on an empty page or at the end does nothing', () => {
    const r = paginate([{ id: 'x', kind: 'break' }, block('a', 100), { id: 'br', kind: 'break' }, block('b', 100), { id: 'end', kind: 'break' }],
      { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a'], ['b']]);
  });

  it('never splits a chart: it moves whole; a chart taller than a page stands alone, clipped and reported', () => {
    const r = paginate([block('a', 700), block('chart', 500, { split: 'never' }), block('huge', 1500, { split: 'never' })], { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a'], ['chart'], ['huge']]);
    expect(r.pages[2].pieces[0]).toMatchObject({ overflow: true, visible: 1000 });
    expect(r.overflow).toEqual(['huge']);
  });

  it('flows text on to the next page, cut on whole lines, with at least the orphan / widow lines on each side', () => {
    const r = paginate([block('a', 900), block('text', 400, { split: 'slice', step: 20, minSlice: 60 })], { pageHeight: 1000 });
    // 100 px left: 5 lines fit, so 100 here and 300 on the next page
    expect(r.pages[0].pieces[1]).toMatchObject({ id: 'text', offset: 0, visible: 100 });
    expect(r.pages[1].pieces[0]).toMatchObject({ id: 'text', offset: 100, visible: 300, continued: true });
  });

  it('moves text whole when fewer than the orphan lines fit at the page end', () => {
    const r = paginate([block('a', 960), block('text', 400, { split: 'slice', step: 20, minSlice: 60 })], { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a'], ['text']]);
    expect(r.pages[1].pieces[0].offset).toBeUndefined();
  });

  it('keeps a heading with the block that follows it', () => {
    const r = paginate([block('a', 800), block('h', 50, { keepWithNext: true }), block('chart', 300, { split: 'never' })], { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a'], ['h', 'chart']]);
  });

  it('breaks a table between rows and repeats the column header on every continuation page', () => {
    const rows = Array.from({ length: 40 }, () => 40);
    const r = paginate([block('a', 500), { id: 't', kind: 'table', headerHeight: 50, captionHeight: 30, rowHeights: rows }],
      { pageHeight: 1000, repeatTableHeader: true });
    const pieces = r.pages.flatMap(p => p.pieces.filter(x => x.id === 't'));
    expect(pieces.length).toBe(3);
    // page 1: 500 used, caption 30 + header 50 + 10 rows = 480 <= 500
    expect(pieces[0]).toMatchObject({ rows: [0, 10], header: true, caption: true });
    // page 2: header 50 + 23 rows = 970
    expect(pieces[1]).toMatchObject({ rows: [10, 33], header: true, continued: true });
    expect(pieces[2]).toMatchObject({ rows: [33, 40], header: true, continued: true });
    expect(pieces[1].caption).toBeUndefined();
    expect(pieces.every(p => p.header)).toBe(true);
  });

  it('without repeated header only the first piece of a table carries the header', () => {
    const r = paginate([{ id: 't', kind: 'table', headerHeight: 50, rowHeights: Array(40).fill(40) }], { pageHeight: 1000, repeatTableHeader: false });
    const pieces = r.pages.flatMap(p => p.pieces);
    expect(pieces[0].header).toBe(true);
    expect(pieces.slice(1).every(p => p.header === false)).toBe(true);
    expect(pieces.map(p => p.rows)).toEqual([[0, 23], [23, 40]]);
  });

  it('starts a table on the next page when its header and first row do not fit', () => {
    const r = paginate([block('a', 930), { id: 't', kind: 'table', headerHeight: 50, rowHeights: [40, 40] }], { pageHeight: 1000 });
    expect(ids(r)).toEqual([['a'], ['t']]);
  });

  it('lists headings with the page they land on for the table of contents', () => {
    const r = paginate([
      block('h1', 40, { heading: { level: 1, text: 'Overview' } }),
      block('a', 940),
      block('h2', 40, { heading: { level: 2, text: 'Vendors' } })
    ], { pageHeight: 1000 });
    expect(r.toc).toEqual([
      { id: 'h1', level: 1, text: 'Overview', page: 1 },
      { id: 'h2', level: 2, text: 'Vendors', page: 2 }
    ]);
  });
});
