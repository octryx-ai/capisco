import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../../appbuilder/types';
import { resolveI18n } from '../../appbuilder/utils/textResolve';
import { getBindingContextSnapshot, resolveBindingString } from '../../appbuilder/utils/binding';
import { VizThemeOverrideContext } from '../../appbuilder/viz/useVizTheme';
import type { BrandFont, BrandProfile, ReportSettings } from '../model/types';
import { bandHeight, bandUsed, mmToPx, paperBox } from '../model/paper';
import { paginate, type PagePiece } from '../pagination/paginate';
import { bandOnPage, totalPages, type RunningContext } from '../pagination/counters';
import { buildFlow, toPaginateItems, type FlowBlock, type Measure } from './flow';
import { MeasureContext, tableMeasure, useBlockMeasure, type MeasureSink, type TablePart } from './measure';
import { brandPalette, brandVars } from './brandTheme';
import { pageCss } from './printCss';
import { RunningBandView } from './RunningBandView';
import { WidgetView, SectionView } from '../blocks/BlockView';
import { PrintTable } from '../blocks/PrintTable';
import { TocView } from '../blocks/TocView';
import { printOf } from '../blocks/registry';
import './report.css';

/**
 * A report as pages: the same paginator for the builder (edit mode with guides, page preview without), and the
 * print route the PDF renderer opens. Every sheet has the paper's exact size, its header and footer (in the top and
 * bottom margin) and page x of y; the body flows over the sheets by the rules in pagination/paginate.ts.
 */

export type Selection = { kind: 'block'; containerId: string; componentId?: string } | { kind: 'band'; band: 'header' | 'footer' } | null;

export interface LayoutInfo {
  pages: number;
  overflow: string[];
  /** Changes whenever the pagination changes - the print route waits until it stops changing. */
  signature: string;
}

interface Props {
  containers: Container[];
  report: ReportSettings;
  brand: BrandProfile | null;
  fonts?: BrandFont[];
  running: Omit<RunningContext, 't'>;
  mode: 'edit' | 'page' | 'print';
  pageId?: number;
  zoom?: number;
  selection?: Selection;
  onSelect?: (selection: Selection) => void;
  onLayout?: (info: LayoutInfo) => void;
}

const GAP_MM = 4;
const BAND_GAP_MM = 2;

const sameSelection = (a: Selection | undefined, containerId: string, componentId?: string) =>
  !!a && a.kind === 'block' && a.containerId === containerId && (a.componentId || '') === (componentId || '');

export const ReportDocument: React.FC<Props> = ({ containers, report, brand, fonts, running, mode, pageId, zoom = 1, selection, onSelect, onLayout }) => {
  const { t } = useTranslation();
  const editing = mode === 'edit';
  const box = paperBox(report.paper);
  const margins = report.paper.margins;
  const bodyHeightPx = mmToPx(box.innerHeight);
  const flow = useMemo(() => buildFlow(containers, report, mode !== 'edit'), [containers, report, mode]);
  const blocks = useMemo(() => new Map(flow.body.map(b => [b.key, b])), [flow]);

  // ---- measurements reported by the blocks where they are drawn
  const measures = useRef<Record<string, Measure>>({});
  const tableParts = useRef<Record<string, TablePart>>({});
  const [revision, setRevision] = useState(0);
  const frame = useRef<number | null>(null);
  const bump = useCallback(() => {
    if (frame.current !== null) return;
    const schedule =
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: FrameRequestCallback) => setTimeout(() => fn(0), 16) as unknown as number;
    frame.current = schedule(() => {
      frame.current = null;
      setRevision(r => r + 1);
    });
  }, []);
  const sink = useMemo<MeasureSink>(
    () => ({
      block: (key, height, lineHeight) => {
        const old = measures.current[key];
        if (old && Math.abs(old.height - height) <= 1 && (old.lineHeight ?? 0) === (lineHeight ?? 0)) return;
        measures.current[key] = { height, ...(lineHeight ? { lineHeight } : {}) };
        bump();
      },
      table: (key, part) => {
        const old = tableParts.current[key] || {};
        const rows = { ...(old.rows || {}), ...(part.rows || {}) };
        const next: TablePart = { ...old, ...part, rows };
        if (part.count !== undefined && part.count !== old.count) {
          // a new answer: forget row heights beyond the new length
          Object.keys(rows).forEach(k => {
            if (Number(k) >= part.count!) delete rows[Number(k)];
          });
        }
        const before = old.count === undefined ? null : tableMeasure(old);
        const after = tableMeasure(next);
        tableParts.current[key] = next;
        if (!after) return;
        if (before && Math.abs(before.height - after.height) <= 1 && before.rows?.length === after.rows?.length) return;
        measures.current[key] = after;
        bump();
      }
    }),
    [bump]
  );
  useEffect(
    () => () => {
      if (frame.current !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame.current);
    },
    []
  );

  const headingText = useCallback(
    (block: FlowBlock): string => {
      const text = resolveI18n(block.component?.content || '', t);
      return text.includes('{{') ? String(resolveBindingString(text, getBindingContextSnapshot())) : text;
    },
    [t]
  );

  const result = useMemo(() => {
    const items = toPaginateItems(flow.body, measures.current, report, headingText);
    return paginate(items, { pageHeight: bodyHeightPx, gap: mmToPx(GAP_MM), repeatTableHeader: report.breaks.repeatTableHeader });
    // revision: a measurement changed
  }, [flow, report, headingText, bodyHeightPx, revision]);

  const cover = report.firstPage === 'cover' && !!flow.cover;
  const pages = totalPages(result.pages.length, cover);
  const signature = useMemo(() => JSON.stringify(result.pages.map(p => p.pieces.map(x => [x.id, x.rows, x.offset, x.visible]))), [result]);

  useEffect(() => {
    onLayout?.({ pages, overflow: result.overflow, signature });
  }, [pages, result.overflow, signature, onLayout]);

  const ctx: RunningContext = { ...running, t: t as RunningContext['t'] };
  const palette = brandPalette(brand);
  const vizOverride = useMemo(() => ({ mode: 'light' as const, categorical: palette }), [palette?.join(',')]);

  // band geometry: inside the top / bottom margin, next to the body
  const headerH = bandHeight(report.header, Math.max(0, margins.top - BAND_GAP_MM));
  const footerH = bandHeight(report.footer, Math.max(0, margins.bottom - BAND_GAP_MM));
  const headerBox = { top: Math.max(0, margins.top - BAND_GAP_MM - headerH), left: margins.left, width: box.innerWidth, height: headerH };
  const footerBox = { top: box.height - margins.bottom + BAND_GAP_MM, left: margins.left, width: box.innerWidth, height: footerH };
  const bodyStyle: React.CSSProperties = {
    top: `${margins.top}mm`,
    left: `${margins.left}mm`,
    width: `${box.innerWidth}mm`,
    height: `${box.innerHeight}mm`,
    ['--rp-gap' as any]: `${GAP_MM}mm`
  };

  const select = (next: Selection) => (event: React.SyntheticEvent) => {
    if (!editing || !onSelect) return;
    event.stopPropagation();
    onSelect(next);
  };
  const editableProps = (next: Selection, label: string, selected: boolean) =>
    editing
      ? {
          role: 'button',
          tabIndex: 0,
          'aria-label': label,
          'aria-pressed': selected,
          onClick: select(next),
          onKeyDown: (e: React.KeyboardEvent) => {
            if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
              e.preventDefault();
              select(next)(e);
            }
          }
        }
      : {};

  const blockLabel = (component?: ContainerComponent) =>
    component
      ? `${t('reports.block.select', { defaultValue: 'Select block' })}: ${resolveI18n(component.content || '', t) || component.type}`
      : t('reports.block.section', { defaultValue: 'Section / columns' });

  /** A child of a section, selectable on its own in the editor. */
  const sectionChild = (containerId: string) => (component: ContainerComponent) => {
    const selected = sameSelection(selection, containerId, component.id);
    const body = <WidgetView component={component} pageId={pageId} />;
    if (!editing) return body;
    return (
      <div
        className={`rp-piece${selected ? ' is-selected' : ''}`}
        {...editableProps({ kind: 'block', containerId, componentId: component.id }, blockLabel(component), selected)}
      >
        <div className="rp-piece__shield" />
        {body}
      </div>
    );
  };

  const renderBlockBody = (block: FlowBlock, piece: PagePiece) => {
    if (block.kind === 'table' && block.component) {
      return (
        <PrintTable
          component={block.component}
          measureKey={block.key}
          rows={piece.rows}
          header={piece.header !== false}
          caption={piece.rows ? !!piece.caption : true}
        />
      );
    }
    if (block.kind === 'toc') {
      const component = block.component;
      const depth = Number(component?.properties?.depth) || report.toc.depth;
      return <TocView entries={result.toc} offset={cover ? 1 : 0} depth={Math.min(3, Math.max(1, depth))} title={component?.properties?.title} />;
    }
    if (block.kind === 'section' && block.section) {
      return <SectionView section={block.section} pageId={pageId} renderComponent={sectionChild(block.section.id)} />;
    }
    if (block.component) return <WidgetView component={block.component} pageId={pageId} fixedHeight={block.fixedHeight} />;
    return null;
  };

  const piece = (block: FlowBlock, part: PagePiece, first: boolean, key: string) => {
    const selected = block.kind === 'section' ? sameSelection(selection, block.containerId) : sameSelection(selection, block.containerId, block.component?.id);
    const ref: Selection =
      block.kind === 'section'
        ? { kind: 'block', containerId: block.containerId }
        : { kind: 'block', containerId: block.containerId, componentId: block.component?.id };
    const selectable = editing && block.key !== '__toc';
    return (
      <PieceView
        key={key}
        block={block}
        piece={part}
        first={first}
        selected={selected}
        shield={selectable && block.kind !== 'section'}
        interaction={selectable ? editableProps(ref, blockLabel(block.component), selected) : undefined}
        printOnlyLabel={
          editing && block.component && printOf(block.component as any).showOnlyInPrint === true
            ? t('reports.block.printOnly', { defaultValue: 'print only' })
            : null
        }
        overflowLabel={
          part.overflow && mode !== 'print'
            ? t('reports.block.overflow', { defaultValue: 'Too tall for one page - cut off. Make it smaller or split it.' })
            : null
        }
      >
        {renderBlockBody(block, part)}
      </PieceView>
    );
  };

  const bands = (pageNumber: number) => (
    <>
      {bandUsed(report.header) && headerH > 0 && bandOnPage(pageNumber, cover, report.header.showOnFirstPage) && (
        <RunningBandView
          band={report.header}
          kind="header"
          ctx={ctx}
          page={{ page: pageNumber, pages }}
          box={headerBox}
          editable={editing}
          selected={selection?.kind === 'band' && selection.band === 'header'}
          onSelect={() => onSelect?.({ kind: 'band', band: 'header' })}
          label={t('reports.band.header', { defaultValue: 'Header' })}
        />
      )}
      {bandUsed(report.footer) && footerH > 0 && bandOnPage(pageNumber, cover, report.footer.showOnFirstPage) && (
        <RunningBandView
          band={report.footer}
          kind="footer"
          ctx={ctx}
          page={{ page: pageNumber, pages }}
          box={footerBox}
          editable={editing}
          selected={selection?.kind === 'band' && selection.band === 'footer'}
          onSelect={() => onSelect?.({ kind: 'band', band: 'footer' })}
          label={t('reports.band.footer', { defaultValue: 'Footer' })}
        />
      )}
    </>
  );

  const guides = editing ? (
    <>
      <span className="rp-guide rp-screen-only" style={bodyStyle} aria-hidden="true" />
      {headerH > 0 && (
        <span
          className="rp-guide rp-screen-only"
          style={{ top: `${headerBox.top}mm`, left: `${headerBox.left}mm`, width: `${headerBox.width}mm`, height: `${headerBox.height}mm` }}
          aria-hidden="true"
        >
          <span className="rp-guide__label">{t('reports.band.header', { defaultValue: 'Header' })}</span>
        </span>
      )}
      {footerH > 0 && (
        <span
          className="rp-guide rp-screen-only"
          style={{ top: `${footerBox.top}mm`, left: `${footerBox.left}mm`, width: `${footerBox.width}mm`, height: `${footerBox.height}mm` }}
          aria-hidden="true"
        >
          <span className="rp-guide__label">{t('reports.band.footer', { defaultValue: 'Footer' })}</span>
        </span>
      )}
    </>
  ) : null;

  const sheet = (key: string, pageNumber: number, content: React.ReactNode) => (
    <div key={key} className="rp-page-frame" style={{ width: `${box.width * zoom}mm`, height: `${box.height * zoom}mm` }}>
      <div className="rp-page-frame__inner" style={zoom !== 1 ? { transform: `scale(${zoom})` } : undefined}>
        <section
          className="rp-page"
          style={{ width: `${box.width}mm`, height: `${box.height}mm` }}
          aria-label={t('report.block.pageOfPages', { defaultValue: 'Page {{page}} of {{pages}}', page: pageNumber, pages })}
          data-page={pageNumber}
        >
          {guides}
          {bands(pageNumber)}
          {content}
        </section>
      </div>
    </div>
  );

  const coverPage =
    cover && flow.cover
      ? sheet(
          'cover',
          1,
          <div className="rp-cover" style={bodyStyle}>
            {flow.cover.map(block => piece(block, { id: block.key }, false, block.key))}
          </div>
        )
      : null;

  return (
    <VizThemeOverrideContext.Provider value={vizOverride}>
      <MeasureContext.Provider value={sink}>
        <style>{pageCss(report.paper)}</style>
        <div className={`rp-pages rp-paper${editing ? ' rp-edit' : ''}`} style={brandVars(brand, fonts)} data-report-pages={pages}>
          {coverPage}
          {result.pages.map((page, index) => {
            const pageNumber = index + 1 + (cover ? 1 : 0);
            const seen = new Set<string>();
            return sheet(
              `p${index}`,
              pageNumber,
              <div className="rp-body" style={bodyStyle}>
                {page.pieces.map((part, i) => {
                  const block = blocks.get(part.id);
                  if (!block) return null;
                  const first = !part.continued && !seen.has(part.id);
                  seen.add(part.id);
                  return piece(block, part, first, `${part.id}:${i}`);
                })}
                {editing &&
                  page.breakAfter &&
                  blocks.get(page.breakAfter)?.component &&
                  (() => {
                    const br = blocks.get(page.breakAfter!)!;
                    const selected = sameSelection(selection, br.containerId, br.component!.id);
                    return (
                      <div
                        className={`rp-break-guide rp-screen-only${selected ? ' is-selected' : ''}`}
                        {...editableProps(
                          { kind: 'block', containerId: br.containerId, componentId: br.component!.id },
                          t('reports.block.pageBreak', { defaultValue: 'Page break' }),
                          selected
                        )}
                      >
                        {t('reports.block.pageBreak', { defaultValue: 'Page break' })}
                      </div>
                    );
                  })()}
              </div>
            );
          })}
        </div>
      </MeasureContext.Provider>
    </VizThemeOverrideContext.Provider>
  );
};

interface PieceProps {
  block: FlowBlock;
  piece: PagePiece;
  first: boolean;
  selected: boolean;
  shield: boolean;
  interaction?: Record<string, unknown>;
  printOnlyLabel: string | null;
  overflowLabel: string | null;
  children: React.ReactNode;
}

/** One block (or the part of it) on one sheet; the first piece reports the block's natural height. */
const PieceView: React.FC<PieceProps> = ({ block, piece, first, selected, shield, interaction, printOnlyLabel, overflowLabel, children }) => {
  const inner = useRef<HTMLDivElement>(null);
  useBlockMeasure(block.key, inner, first && block.kind !== 'table');
  const sliced = piece.visible !== undefined;
  return (
    <div
      className={`rp-piece${sliced ? ' rp-piece--clip' : ''}${selected ? ' is-selected' : ''}`}
      style={sliced ? { height: piece.visible } : undefined}
      data-block={block.key}
      id={first && block.headingLevel > 0 ? `rp-${block.key}` : undefined}
      {...(interaction || {})}
    >
      {shield && <div className="rp-piece__shield" />}
      {printOnlyLabel && <span className="rp-print-only-mark">{printOnlyLabel}</span>}
      <div ref={inner} className="rp-piece__inner" style={piece.offset ? { transform: `translateY(${-piece.offset}px)` } : undefined}>
        {children}
      </div>
      {overflowLabel && <div className="rp-overflow-note rp-screen-only">{overflowLabel}</div>}
    </div>
  );
};

export default ReportDocument;
