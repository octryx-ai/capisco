import type { Container, ContainerComponent } from '../../appbuilder/types';
import { getComponentModule } from '../../appbuilder/modules/registry';
import type { BreakSettings, HeaderFooterBlockType, PrintOptions } from '../model/types';
import { newId } from '../model/defaults';
import { translate } from '../../appbuilder/utils/translate';

/**
 * The building blocks of a report: the App Builder's own components - heading, text with
 * values, KPIs (stat), charts of every type, table (aggrid), pivot, sections/columns - plus the two report
 * components `pagebreak` and `toc`. A block is an ordinary component in the page's containers, so data, bindings,
 * registered statements, masking, the page check and the Chart-Builder work as on any page.
 */

/** App Builder widgets a chart block can be - every chart family the App Builder has. */
export const CHART_WIDGET_TYPES = [
  'chart',
  'bignumber',
  'stat',
  'gauge',
  'funnel',
  'scatter',
  'heatmap',
  'histogram',
  'radar',
  'treemap',
  'sparkline',
  'sankey',
  'waterfall',
  'boxplot',
  'statetimeline',
  'geomap',
  'choropleth',
  'wordcloud',
  'chord',
  'parcoords',
  'calendarheatmap',
  'sunburst',
  'partition',
  'timeseriestable',
  'bullet',
  'gantt',
  'horizon',
  'roc',
  'confusion',
  'graph'
];

/** Widgets the print view draws as a table that breaks between rows (repeated column header). */
export const TABLE_TYPES = ['aggrid'];

/** Interactive widgets: hidden in print unless print.hide is false. */
export const INTERACTIVE_TYPES = [
  'button',
  'buttongroup',
  'input',
  'textarea',
  'select',
  'multiselect',
  'checkbox',
  'radiogroup',
  'switch',
  'datepicker',
  'slider',
  'filepicker',
  'filterbar',
  'parameterform',
  'form',
  'formbuilder',
  'modal'
];

/** Default printed height of a chart, CSS px (about 70 mm). */
export const DEFAULT_CHART_HEIGHT_PX = 260;

export const printOf = (item: { print?: unknown } | undefined | null): PrintOptions =>
  (item && typeof (item as any).print === 'object' && (item as any).print) || {};

/** Hidden in print: print.hide, or an interactive widget without print.hide = false. */
export const hiddenInPrint = (component: ContainerComponent): boolean => {
  const print = printOf(component as any);
  if (typeof print.hide === 'boolean') return print.hide;
  return INTERACTIVE_TYPES.includes(component.type);
};

export type FlowKind = 'break' | 'table' | 'slice' | 'never' | 'toc';

/**
 * How a block behaves at a page end: page break; table (breaks between rows when it reads a page query); toc;
 * never (moved whole: avoidSplit types, headings, sections); slice (everything else - text flows on).
 */
export const flowKindOf = (component: ContainerComponent, breaks: Pick<BreakSettings, 'avoidSplit'>): FlowKind => {
  if (component.type === 'pagebreak') return 'break';
  if (component.type === 'toc') return 'toc';
  if (TABLE_TYPES.includes(component.type) && typeof component.properties?.queryName === 'string' && component.properties.queryName) {
    return 'table';
  }
  const print = printOf(component as any);
  if (typeof print.avoidSplit === 'boolean') return print.avoidSplit ? 'never' : 'slice';
  if (component.type === 'heading') return 'never';
  if (breaks.avoidSplit.includes(component.type)) return 'never';
  // "chart" in avoidSplit stands for every chart family ("never split charts")
  if ((CHART_WIDGET_TYPES.includes(component.type) || component.type === 'pivot') && breaks.avoidSplit.includes('chart')) return 'never';
  return 'slice';
};

/** Level of a heading for the table of contents: properties.level 1-3 or "h1".."h3"; 0 = not a TOC heading. */
export const headingLevel = (component: ContainerComponent): number => {
  if (component.type !== 'heading') return 0;
  const raw = String(component.properties?.level ?? 'h2')
    .toLowerCase()
    .replace(/^h/, '');
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 2;
};

/** Charts are drawn at a fixed height in the report (flowHeight, px); everything else at its natural height. */
export const fixedHeightPx = (component: ContainerComponent): number | null => {
  const explicit = Number((component as any).flowHeight);
  if (Number.isFinite(explicit) && explicit >= 40) return Math.min(1600, explicit);
  if (CHART_WIDGET_TYPES.includes(component.type) && !['stat', 'bignumber'].includes(component.type)) return DEFAULT_CHART_HEIGHT_PX;
  return null;
};

export type PaletteGroup = 'content' | 'page';

export interface BodyBlockDef {
  key: string;
  group: PaletteGroup;
  /** A short glyph for the palette (as in the approved mock). */
  glyph: string;
  labelKey: string;
  label: string;
  /** What gets inserted: a component into the current run, or a new section. */
  create: () => { component?: ContainerComponent; container?: Container };
}

/** A widget from the App Builder registry with its own defaults. */
export const widget = (type: string, content?: string, properties: Record<string, any> = {}, extra: Partial<ContainerComponent> = {}): ContainerComponent => {
  const base = getComponentModule(type)?.createNew() || { type, properties: {} };
  return {
    ...base,
    ...extra,
    id: newId(type),
    type,
    content: content ?? base.content ?? '',
    properties: { ...(base.properties || {}), ...properties }
  } as ContainerComponent;
};

export const newSection = (layoutType: 'full-width' | 'columns' = 'full-width', columnCount = 2): Container => ({
  id: newId('section'),
  type: 'container',
  layout: 'report',
  layoutType,
  ...(layoutType === 'columns' ? { columnCount, columnGap: 12 } : {}),
  components: []
});

/** KPI row: a section of three KPI tiles (stat), side by side, never split. */
const kpiRow = (): Container => {
  const section = newSection('columns', 3);
  section.components = [0, 1, 2].map(i => ({
    ...widget('stat', '', { label: translate('reports.block.newKpi', 'Figure {{n}}', { n: i + 1 }), value: '–' }),
    column: i,
    columnSpan: 1
  }));
  return section;
};

export const BODY_BLOCKS: BodyBlockDef[] = [
  {
    key: 'heading',
    group: 'content',
    glyph: 'H',
    labelKey: 'reports.block.heading',
    label: 'Heading',
    create: () => ({ component: widget('heading', translate('reports.block.newHeading', 'Heading'), { level: 'h1' }) })
  },
  {
    key: 'text',
    group: 'content',
    glyph: '¶',
    labelKey: 'reports.block.text',
    label: 'Text with values',
    create: () => ({
      component: widget('text', translate('reports.block.newText', 'Text - values come in with double braces, e.g. the period label of the report.'), {
        variant: 'body',
        multiline: 'true'
      })
    })
  },
  { key: 'kpis', group: 'content', glyph: 'Σ', labelKey: 'reports.block.kpis', label: 'KPI row', create: () => ({ container: kpiRow() }) },
  {
    key: 'chart',
    group: 'content',
    glyph: '⌇',
    labelKey: 'reports.block.chart',
    label: 'Chart (all types)',
    create: () => ({ component: widget('chart', translate('reports.block.newChart', 'Chart'), {}, { flowHeight: DEFAULT_CHART_HEIGHT_PX } as any) })
  },
  {
    key: 'table',
    group: 'content',
    glyph: '▤',
    labelKey: 'reports.block.table',
    label: 'Table (breaks across pages)',
    create: () => ({
      component: widget('aggrid', translate('reports.block.newTable', 'Table'), {
        query: '',
        queryName: '',
        pagination: 'false',
        showCheckbox: 'false',
        enableRowSelection: 'false'
      })
    })
  },
  {
    key: 'pivot',
    group: 'content',
    glyph: '⊞',
    labelKey: 'reports.block.pivot',
    label: 'Pivot',
    create: () => ({ component: widget('pivot', translate('reports.block.newPivot', 'Pivot')) })
  },
  {
    key: 'pageBreak',
    group: 'page',
    glyph: '↵',
    labelKey: 'reports.block.pageBreak',
    label: 'Page break',
    create: () => ({ component: { id: newId('pagebreak'), type: 'pagebreak', content: '', properties: {} } })
  },
  {
    key: 'toc',
    group: 'page',
    glyph: '≡',
    labelKey: 'reports.block.toc',
    label: 'Table of contents',
    create: () => ({ component: { id: newId('toc'), type: 'toc', content: '', properties: {} } })
  },
  {
    key: 'section',
    group: 'page',
    glyph: '▭',
    labelKey: 'reports.block.section',
    label: 'Section / columns',
    create: () => ({ container: newSection('columns', 2) })
  }
];

export const bodyBlock = (key: string): BodyBlockDef | undefined => BODY_BLOCKS.find(b => b.key === key);

export interface HeaderFooterDef {
  type: HeaderFooterBlockType;
  glyph: string;
  labelKey: string;
  label: string;
}

/** Header and footer blocks (left pane "Header & footer"). */
export const HEADER_FOOTER_BLOCKS: HeaderFooterDef[] = [
  { type: 'logo', glyph: '▣', labelKey: 'reports.headerFooter.logo', label: 'Logo' },
  { type: 'logo2', glyph: '▣', labelKey: 'reports.headerFooter.logo2', label: 'Second logo' },
  { type: 'title', glyph: 'T', labelKey: 'reports.headerFooter.title', label: 'Report title' },
  { type: 'pageNumber', glyph: '#', labelKey: 'reports.headerFooter.pageNumber', label: 'Page x of y' },
  { type: 'period', glyph: '⏱', labelKey: 'reports.headerFooter.period', label: 'Period' },
  { type: 'generatedAt', glyph: '⏱', labelKey: 'reports.headerFooter.generatedAt', label: 'Created at' },
  { type: 'tenant', glyph: '⌂', labelKey: 'reports.headerFooter.tenant', label: 'Tenant' },
  { type: 'confidentiality', glyph: '!', labelKey: 'reports.headerFooter.confidentiality', label: 'Confidentiality' },
  { type: 'legal', glyph: '§', labelKey: 'reports.headerFooter.legal', label: 'Legal footer text' },
  { type: 'text', glyph: 'A', labelKey: 'reports.headerFooter.text', label: 'Free text' }
];

export const headerFooterDef = (type: string): HeaderFooterDef | undefined => HEADER_FOOTER_BLOCKS.find(b => b.type === type);
