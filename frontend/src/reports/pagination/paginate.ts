/**
 * Pagination of a report body, pure and unit-free, shared by page view, print route and PDF: page breaks start a page,
 * `never` blocks move whole (taller than a page they get their own, marked `overflow`), `slice` blocks continue cut at
 * multiples of `step`. Tables break between rows and repeat their header with `repeatHeader`, and `keepWithNext` keeps
 * a block on the page where the next one starts.
 */

export type SplitMode = 'never' | 'slice';

export interface BlockItem {
  id: string;
  kind: 'block';
  height: number;
  split?: SplitMode;
  /** slice: cuts snap to multiples of this (line height). */
  step?: number;
  /** slice: least height on either side of a cut (orphans / widows); default from the options. */
  minSlice?: number;
  keepWithNext?: boolean;
  breakBefore?: boolean;
  /** Headings feed the table of contents. */
  heading?: { level: number; text: string };
}

export interface TableItem {
  id: string;
  kind: 'table';
  /** Title above the table (part of the first piece only), may be 0. */
  captionHeight?: number;
  headerHeight: number;
  rowHeights: number[];
  keepWithNext?: boolean;
  breakBefore?: boolean;
}

export interface BreakItem {
  id: string;
  kind: 'break';
}

export type FlowItem = BlockItem | TableItem | BreakItem;

export interface PagePiece {
  id: string;
  /** Tables: rows [from, to) on this page. */
  rows?: [number, number];
  /** Tables: draw the column header on this piece. */
  header?: boolean;
  /** Tables: draw the caption on this piece. */
  caption?: boolean;
  /** slice: the visible window of the block on this page. */
  offset?: number;
  visible?: number;
  /** This piece continues a block begun on an earlier page. */
  continued?: boolean;
  /** Does not fit even on an empty page - clipped. */
  overflow?: boolean;
}

export interface Page {
  pieces: PagePiece[];
  used: number;
  /** The page break block that ended this page, if one did. */
  breakAfter?: string;
}

export interface TocEntry {
  id: string;
  level: number;
  text: string;
  /** 1-based index into the returned pages (the caller adds a title page offset). */
  page: number;
}

export interface PaginateOptions {
  /** Body height of one page. */
  pageHeight: number;
  /** Vertical gap between two blocks on the same page (not at the top of a page). */
  gap?: number;
  repeatTableHeader?: boolean;
  /** Smallest slice of a `slice` block on either side of a cut (default: 2 steps, at least 24). */
  minSlice?: number;
}

export interface PaginateResult {
  pages: Page[];
  toc: TocEntry[];
  /** Ids of blocks that do not fit on an empty page. */
  overflow: string[];
}

const EPS = 0.5;

const sliceMin = (item: BlockItem, options: PaginateOptions): number =>
  item.minSlice ?? options.minSlice ?? Math.max(24, (item.step || 0) * 2);

/** The least that must fit on the current page for `item` to start there. */
const firstPieceHeight = (item: FlowItem | undefined, options: PaginateOptions): number => {
  if (!item || item.kind === 'break') return 0;
  if (item.kind === 'table') {
    return (item.captionHeight || 0) + item.headerHeight + (item.rowHeights[0] || 0);
  }
  if (item.split === 'slice') return Math.min(item.height, sliceMin(item, options));
  return item.height;
};

export const paginate = (items: FlowItem[], options: PaginateOptions): PaginateResult => {
  const pageHeight = Math.max(1, options.pageHeight);
  const gap = Math.max(0, options.gap ?? 0);
  const repeatHeader = options.repeatTableHeader !== false;
  const pages: Page[] = [{ pieces: [], used: 0 }];
  const toc: TocEntry[] = [];
  const overflow: string[] = [];

  const current = () => pages[pages.length - 1];
  const newPage = () => { pages.push({ pieces: [], used: 0 }); };
  const gapBefore = () => (current().pieces.length > 0 ? gap : 0);
  const remaining = () => pageHeight - current().used - gapBefore();
  const place = (piece: PagePiece, height: number) => {
    const page = current();
    page.used += gapBefore() + height;
    page.pieces.push(piece);
  };

  /** What `items[i]` and the blocks it keeps with need on one page. */
  const chainHeight = (i: number, depth = 0): number => {
    const item = items[i];
    if (!item || item.kind === 'break') return 0;
    if (!item.keepWithNext || depth > 20) return firstPieceHeight(item, options);
    const own = item.kind === 'table'
      ? (item.captionHeight || 0) + item.headerHeight + item.rowHeights.reduce((a, b) => a + b, 0)
      : item.height;
    const next = items[i + 1];
    if (!next || next.kind === 'break') return own;
    return own + gap + chainHeight(i + 1, depth + 1);
  };

  items.forEach((item, index) => {
    if (item.kind === 'break') {
      if (current().pieces.length > 0) {
        current().breakAfter = item.id;
        newPage();
      }
      return;
    }
    if (item.breakBefore && current().pieces.length > 0) newPage();

    // keep with next: start on a fresh page when the chain does not fit here but would fit on an empty page
    if (item.keepWithNext && current().pieces.length > 0) {
      const need = chainHeight(index);
      if (need > remaining() + EPS && need <= pageHeight + EPS) newPage();
    }

    if (item.kind === 'block') {
      if (item.heading) toc.push({ id: item.id, level: item.heading.level, text: item.heading.text, page: pages.length });
      placeBlock(item);
      if (item.heading) toc[toc.length - 1].page = pageIndexOf(item.id);
      return;
    }
    placeTable(item);
  });

  function pageIndexOf(id: string): number {
    const i = pages.findIndex(p => p.pieces.some(piece => piece.id === id));
    return i < 0 ? pages.length : i + 1;
  }

  function placeBlock(item: BlockItem) {
    const height = Math.max(0, item.height);
    if (height <= remaining() + EPS) {
      place({ id: item.id }, height);
      return;
    }
    if (item.split === 'slice') {
      sliceBlock(item, height);
      return;
    }
    // never split: next page; a block taller than a page stands alone, clipped
    if (current().pieces.length > 0) newPage();
    if (height > pageHeight + EPS) {
      overflow.push(item.id);
      place({ id: item.id, overflow: true, visible: pageHeight }, pageHeight);
      return;
    }
    place({ id: item.id }, height);
  }

  function sliceBlock(item: BlockItem, height: number) {
    const step = item.step && item.step > 0 ? item.step : 1;
    const min = sliceMin(item, options);
    const snap = (h: number) => Math.floor((h + EPS) / step) * step;
    let offset = 0;
    while (offset < height - EPS) {
      const left = height - offset;
      const room = remaining();
      if (left <= room + EPS) {
        place({ id: item.id, ...(offset > 0 ? { offset, visible: left, continued: true } : {}) }, left);
        return;
      }
      let take = snap(room);
      // widows: leave at least `min` for the next page
      if (left - take < min) take = snap(left - min);
      // orphans: at least `min` here, else start on the next page
      if (take < min) {
        if (current().pieces.length > 0) { newPage(); continue; }
        take = Math.max(step, snap(room));
      }
      place({ id: item.id, offset, visible: take, ...(offset > 0 ? { continued: true } : {}) }, take);
      offset += take;
      newPage();
    }
  }

  function placeTable(item: TableItem) {
    const caption = item.captionHeight || 0;
    const rows = item.rowHeights;
    // a table starts only where its caption, header and first row fit
    if (firstPieceHeight(item, options) > remaining() + EPS && current().pieces.length > 0) newPage();
    let from = 0;
    let first = true;
    if (rows.length === 0) {
      place({ id: item.id, rows: [0, 0], header: true, caption: caption > 0 }, caption + item.headerHeight);
      return;
    }
    while (from < rows.length) {
      const withHeader = first || repeatHeader;
      let used = (first ? caption : 0) + (withHeader ? item.headerHeight : 0);
      const room = remaining();
      let to = from;
      while (to < rows.length && used + rows[to] <= room + EPS) {
        used += rows[to];
        to += 1;
      }
      if (to === from) {
        if (current().pieces.length > 0) { newPage(); continue; }
        // one row taller than a whole page: alone, clipped
        overflow.push(item.id);
        to = from + 1;
        used = Math.min(pageHeight, used + rows[from]);
      }
      place({
        id: item.id,
        rows: [from, to],
        header: withHeader,
        ...(first && caption > 0 ? { caption: true } : {}),
        ...(first ? {} : { continued: true })
      }, used);
      from = to;
      first = false;
      if (from < rows.length) newPage();
    }
  }

  // a trailing empty page (a break at the very end) is dropped
  if (pages.length > 1 && current().pieces.length === 0) pages.pop();
  return { pages, toc, overflow: [...new Set(overflow)] };
};
