/**
 * The print settings of a report, stored in settings.report of a page with settings.pageType = "report". The body is
 * the page's containers and components, the data its page queries.
 */

export type PaperSize = 'A4' | 'A3' | 'Letter';
export type Orientation = 'portrait' | 'landscape';

/** Millimetres, 0-50 each. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PaperSettings {
  size: PaperSize;
  orientation: Orientation;
  margins: Margins;
}

export type HeaderFooterBlockType =
  | 'logo'
  | 'logo2'
  | 'title'
  | 'text'
  | 'period'
  | 'tenant'
  | 'pageNumber'
  | 'generatedAt'
  | 'confidentiality'
  | 'legal';

export interface HeaderFooterBlock {
  type: HeaderFooterBlockType;
  /** logo / logo2: height in mm (default 8). */
  height?: number;
  /** text: the text; confidentiality: overrides the design's line. */
  text?: string;
  /** period / tenant: the parameter name (default: the first of that type). */
  parameter?: string;
  /** pageNumber: 'page' | 'pageOfPages' (default); generatedAt: 'date' | 'dateTime' (default). */
  format?: string;
  /** Unknown keys stay ("the page is the JSON"). */
  [key: string]: unknown;
}

export type SlotName = 'left' | 'center' | 'right';

export interface RunningBand {
  /** Height in mm (0-40), inside the top (header) or bottom (footer) margin. */
  height: number;
  showOnFirstPage: boolean;
  left: HeaderFooterBlock[];
  center: HeaderFooterBlock[];
  right: HeaderFooterBlock[];
  [key: string]: unknown;
}

export interface TocSettings {
  enabled: boolean;
  /** Heading levels 1-3. */
  depth: number;
}

export interface BreakSettings {
  repeatTableHeader: boolean;
  /** Component types never split across a page end. */
  avoidSplit: string[];
  headingKeepWithNext: boolean;
  /** Minimum lines of text at a page end / start (1-5). */
  orphans: number;
  widows: number;
}

export type ReportParameterType = 'tenant' | 'period' | 'text' | 'number' | 'date' | 'select' | 'boolean';

export interface ReportParameter {
  /** [a-z][a-zA-Z0-9_]{0,39}, unique. */
  name: string;
  type: ReportParameterType;
  label?: string;
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
  options?: { value: string; label?: string }[];
  [key: string]: unknown;
}

export interface ReportSettings {
  version: 1;
  title?: string;
  paper: PaperSettings;
  /** 'auto' (the design of the tenant parameter / own tenant / standard) or a design uuid. */
  brand: { profile: string };
  /** 'cover': page 1 is a title page without header/footer; its content is the first container. */
  firstPage: 'normal' | 'cover';
  header: RunningBand;
  footer: RunningBand;
  toc: TocSettings;
  breaks: BreakSettings;
  parameters: ReportParameter[];
  [key: string]: unknown;
}

/** `print` on a component or container. */
export interface PrintOptions {
  breakBefore?: 'auto' | 'page';
  breakAfter?: 'auto' | 'page';
  avoidSplit?: boolean;
  hide?: boolean;
  showOnlyInPrint?: boolean;
  /** heading only: false = not in the table of contents. */
  toc?: boolean;
}

/** Report design ("Report-Design"). */
export interface BrandColors {
  primary?: string;
  text?: string;
  heading?: string;
  accent?: string;
  surface?: string;
  border?: string;
  chartPalette?: string[];
}

export interface BrandAsset {
  uuid: string;
  url: string;
  contentType: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  sha256?: string;
  /** Only in the render context. */
  dataUri?: string;
}

export type LocalizedText = Record<string, string>;

export interface BrandProfile {
  uuid?: string;
  name: string;
  tenantId?: number | null;
  tenantName?: string;
  isDefault?: boolean;
  colors: BrandColors;
  font?: string;
  headingFont?: string;
  footerText?: LocalizedText;
  confidentialityText?: LocalizedText;
  logo?: BrandAsset | null;
  logo2?: BrandAsset | null;
  revision?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface BrandFont {
  key: string;
  label: string;
  cssFamily: string;
}

/** Resolved parameters (POST /parameters/resolve, render context). */
export interface ResolvedParameters {
  parameters: Record<string, any>;
  values: Record<string, unknown>;
  definitions?: ReportParameter[];
}
