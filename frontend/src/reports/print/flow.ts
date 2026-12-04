import type { Container, ContainerComponent } from '../../appbuilder/types';
import type { ReportSettings } from '../model/types';
import { fixedHeightPx, flowKindOf, headingLevel, hiddenInPrint, printOf, type FlowKind } from '../blocks/registry';
import { isSection } from '../blocks/bodyOps';
import type { FlowItem } from '../pagination/paginate';

/**
 * From the page's containers to what the paginator places: one flow block per component of a run, one per section
 * (columns container), the cover (firstPage = cover: the first container) apart.
 */

export interface FlowBlock {
  key: string;
  containerId: string;
  kind: FlowKind | 'section';
  component?: ContainerComponent;
  section?: Container;
  /** Charts: drawn at this height (px); null = natural height, measured. */
  fixedHeight: number | null;
  headingLevel: number;
  /** Counts for the table of contents (heading, print.toc !== false). */
  inToc: boolean;
  breakBefore: boolean;
  breakAfter: boolean;
}

export interface Flow {
  cover: FlowBlock[] | null;
  body: FlowBlock[];
}

/** In print: without hidden and interactive widgets. The builder shows everything (print-only blocks marked). */
const visibleInPrint = (component: ContainerComponent, forPrint: boolean): boolean =>
  forPrint ? !hiddenInPrint(component) : true;

const blockOf = (component: ContainerComponent, containerId: string, report: ReportSettings): FlowBlock => {
  const print = printOf(component as any);
  const kind = flowKindOf(component, report.breaks);
  const level = headingLevel(component);
  return {
    key: component.id,
    containerId,
    kind,
    component,
    fixedHeight: kind === 'never' || kind === 'slice' ? fixedHeightPx(component) : null,
    headingLevel: level,
    inToc: level > 0 && level <= report.toc.depth && print.toc !== false,
    breakBefore: print.breakBefore === 'page',
    breakAfter: print.breakAfter === 'page'
  };
};

const containerBlocks = (container: Container, report: ReportSettings, forPrint: boolean): FlowBlock[] => {
  const print = printOf(container as any);
  if (forPrint && print.hide === true) return [];
  if (isSection(container)) {
    return [{
      key: container.id,
      containerId: container.id,
      kind: 'section',
      section: container,
      fixedHeight: null,
      headingLevel: 0,
      inToc: false,
      breakBefore: print.breakBefore === 'page',
      breakAfter: print.breakAfter === 'page'
    }];
  }
  const blocks = (container.components || [])
    .filter(component => visibleInPrint(component, forPrint))
    .map(component => blockOf(component, container.id, report));
  if (blocks.length > 0) {
    if (print.breakBefore === 'page') blocks[0] = { ...blocks[0], breakBefore: true };
    if (print.breakAfter === 'page') blocks[blocks.length - 1] = { ...blocks[blocks.length - 1], breakAfter: true };
  }
  return blocks;
};

export const buildFlow = (containers: Container[], report: ReportSettings, forPrint: boolean): Flow => {
  const list = Array.isArray(containers) ? containers : [];
  const cover = report.firstPage === 'cover' && list.length > 0 ? containerBlocks(list[0], report, forPrint) : null;
  const rest = report.firstPage === 'cover' ? list.slice(1) : list;
  const body = rest.flatMap(container => containerBlocks(container, report, forPrint));
  // toc enabled without a toc component: right at the start of the body (after the cover)
  if (report.toc.enabled && !list.some(c => (c.components || []).some(x => x.type === 'toc'))) {
    body.unshift({ key: '__toc', containerId: '', kind: 'toc', fixedHeight: null, headingLevel: 0, inToc: false, breakBefore: false, breakAfter: true });
  }
  return { cover, body };
};

export interface Measure {
  height: number;
  /** slice blocks: the line height the cuts snap to. */
  lineHeight?: number;
  /** tables. */
  caption?: number;
  header?: number;
  rows?: number[];
}

/** A rough height for a block not measured yet (the first frame) - replaced as soon as it is measured. */
const GUESS = 48;

export const toPaginateItems = (
  blocks: FlowBlock[],
  measures: Record<string, Measure | undefined>,
  report: ReportSettings,
  headingText: (block: FlowBlock) => string
): FlowItem[] => {
  const items: FlowItem[] = [];
  blocks.forEach((block, index) => {
    if (block.kind === 'break') {
      items.push({ id: block.key, kind: 'break' });
      return;
    }
    const m = measures[block.key];
    const next = blocks[index + 1];
    const keepWithNext = block.headingLevel > 0 && report.breaks.headingKeepWithNext && !!next && next.kind !== 'break';
    if (block.kind === 'table' && m?.rows) {
      items.push({
        id: block.key, kind: 'table', captionHeight: m.caption || 0, headerHeight: m.header || 0, rowHeights: m.rows,
        keepWithNext, breakBefore: block.breakBefore
      });
    } else {
      const height = block.fixedHeight ?? m?.height ?? GUESS;
      const line = m?.lineHeight && m.lineHeight > 0 ? m.lineHeight : undefined;
      items.push({
        id: block.key,
        kind: 'block',
        height,
        split: block.kind === 'slice' ? 'slice' : 'never',
        ...(line ? { step: line, minSlice: minSliceFor(report, line) } : {}),
        keepWithNext,
        breakBefore: block.breakBefore,
        ...(block.inToc ? { heading: { level: block.headingLevel, text: headingText(block) } } : {})
      });
    }
    if (block.breakAfter) items.push({ id: `${block.key}:after`, kind: 'break' });
  });
  return items;
};

/** Smallest text slice at a page end / start, in px: orphans / widows lines. */
export const minSliceFor = (report: ReportSettings, lineHeight = 20): number =>
  Math.max(report.breaks.orphans, report.breaks.widows) * lineHeight;
