import type { BreakSettings, HeaderFooterBlock, Margins, ReportParameter, ReportParameterType, ReportSettings, RunningBand } from './types';
import { PAPER_FORMATS } from './paper';

let counter = 0;
/** A short id for sections and blocks. */
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const DEFAULT_MARGINS: Margins = { top: 20, right: 18, bottom: 20, left: 18 };
export const DEFAULT_AVOID_SPLIT = ['chart', 'stat', 'bignumber', 'card'];

export const PARAMETER_TYPES: ReportParameterType[] = ['tenant', 'period', 'text', 'number', 'date', 'select', 'boolean'];
export const PARAMETER_NAME = /^[a-z][a-zA-Z0-9_]{0,39}$/;
export const MAX_PARAMETERS = 20;
export const MAX_SLOT_BLOCKS = 5;

const DEFAULT_BREAKS: BreakSettings = {
  repeatTableHeader: true,
  avoidSplit: DEFAULT_AVOID_SPLIT,
  headingKeepWithNext: true,
  orphans: 3,
  widows: 3
};

/** A new report as the approved mock shows it: logo + title/period on top, confidentiality + page x of y below. */
export const defaultReport = (title?: string): ReportSettings => ({
  version: 1,
  ...(title ? { title } : {}),
  paper: { size: 'A4', orientation: 'portrait', margins: { ...DEFAULT_MARGINS } },
  brand: { profile: 'auto' },
  firstPage: 'normal',
  header: { height: 14, showOnFirstPage: true, left: [{ type: 'logo' }], center: [], right: [{ type: 'title' }, { type: 'period' }] },
  footer: {
    height: 12,
    showOnFirstPage: true,
    left: [{ type: 'legal' }],
    center: [{ type: 'confidentiality' }],
    right: [{ type: 'pageNumber', format: 'pageOfPages' }]
  },
  toc: { enabled: false, depth: 2 },
  breaks: { ...DEFAULT_BREAKS, avoidSplit: [...DEFAULT_AVOID_SPLIT] },
  parameters: [
    { name: 'tenant', type: 'tenant', label: 'Tenant', default: 'user', required: true },
    { name: 'period', type: 'period', label: 'Period', default: 'previousMonth', required: true }
  ]
});

/** An empty band (spec defaults when a report names none). */
const emptyBand = (height: number): RunningBand => ({ height, showOnFirstPage: true, left: [], center: [], right: [] });

const num = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const isObject = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);

const slot = (value: unknown): HeaderFooterBlock[] =>
  (Array.isArray(value) ? value : []).filter((b: any) => isObject(b) && typeof b.type === 'string').slice(0, MAX_SLOT_BLOCKS) as HeaderFooterBlock[];

const band = (value: unknown, height: number): RunningBand => {
  if (!isObject(value)) return emptyBand(height);
  return {
    ...value,
    height: num(value.height, height, 0, 40),
    showOnFirstPage: value.showOnFirstPage !== false,
    left: slot(value.left),
    center: slot(value.center),
    right: slot(value.right)
  };
};

const parameters = (value: unknown): ReportParameter[] =>
  (Array.isArray(value) ? value : [])
    .filter((p: any) => isObject(p) && typeof p.name === 'string' && PARAMETER_TYPES.includes(p.type))
    .slice(0, MAX_PARAMETERS) as ReportParameter[];

/**
 * settings.report of a layout, completed with the spec's defaults. Unknown keys stay (the page is the JSON);
 * a missing or partial `report` never breaks the builder.
 */
export const normalizeReport = (raw: unknown, pageName?: string): ReportSettings => {
  const r = isObject(raw) ? raw : {};
  const paper = isObject(r.paper) ? r.paper : {};
  const margins = isObject(paper.margins) ? paper.margins : {};
  const breaks = isObject(r.breaks) ? r.breaks : {};
  const toc = isObject(r.toc) ? r.toc : {};
  return {
    ...r,
    version: 1,
    ...(typeof r.title === 'string' && r.title ? { title: r.title } : pageName ? { title: pageName } : {}),
    paper: {
      ...paper,
      size: PAPER_FORMATS.includes(paper.size) ? paper.size : 'A4',
      orientation: paper.orientation === 'landscape' ? 'landscape' : 'portrait',
      margins: {
        top: num(margins.top, DEFAULT_MARGINS.top, 0, 50),
        right: num(margins.right, DEFAULT_MARGINS.right, 0, 50),
        bottom: num(margins.bottom, DEFAULT_MARGINS.bottom, 0, 50),
        left: num(margins.left, DEFAULT_MARGINS.left, 0, 50)
      }
    },
    brand: { ...(isObject(r.brand) ? r.brand : {}), profile: typeof r.brand?.profile === 'string' && r.brand.profile ? r.brand.profile : 'auto' },
    firstPage: r.firstPage === 'cover' ? 'cover' : 'normal',
    header: band(r.header, 14),
    footer: band(r.footer, 12),
    toc: { ...toc, enabled: toc.enabled === true, depth: num(toc.depth, 2, 1, 3) },
    breaks: {
      ...breaks,
      repeatTableHeader: breaks.repeatTableHeader !== false,
      avoidSplit: Array.isArray(breaks.avoidSplit) ? breaks.avoidSplit.filter((t: unknown) => typeof t === 'string') : [...DEFAULT_AVOID_SPLIT],
      headingKeepWithNext: breaks.headingKeepWithNext !== false,
      orphans: num(breaks.orphans, 3, 1, 5),
      widows: num(breaks.widows, 3, 1, 5)
    },
    parameters: parameters(r.parameters)
  } as ReportSettings;
};

/** Is this layout's settings a report page? */
export const isReportSettings = (settings: unknown): boolean => isObject(settings) && settings.pageType === 'report';
