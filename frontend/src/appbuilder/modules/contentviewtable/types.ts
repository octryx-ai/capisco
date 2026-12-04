import type {ReferenceOptions} from '../../components/common/ReferenceValue';
import type {CurrencyPrecision} from '../../utils/currencyAmount';
export type ValueType = 
  | 'text' 
  | 'number' 
  | 'date' 
  | 'datetime' 
  | 'timestamp'
  | 'boolean' 
  | 'link' 
  | 'email' 
  | 'phone'
  | 'image'
  | 'badge'
  | 'progress'
  | 'flag'
  | 'custom'
  | 'stringlist';

export interface NumberFormatting extends CurrencyPrecision {
  locale?: string;
  decimals?: number;
  useThousandSeparator?: boolean;
  prefix?: string;
  suffix?: string;
  colorRange?: {
    enabled: boolean;
    min: number;
    max: number;
    startColor: string;
    endColor: string;
  };
}

export interface DateFormatting {
  format?: string;
  locale?: string;
  showTime?: boolean;
}

export interface LinkFormatting {
  target?: '_blank' | '_self';
  rel?: string;
  icon?: boolean;
  text?: string;
}

export interface BadgeFormatting {
  backgroundColor?: string;
  textColor?: string;
  icon?: string;
}

export interface ProgressFormatting {
  min?: number;
  max?: number;
  showValue?: boolean;
  display?: 'percent' | 'value';
  startColor?: string;
  endColor?: string;
}

export interface CustomFormatting {
  template?: string;
  cssClass?: string;
}

export interface StringListFormatting {
  separator?: string;
  bulletSymbol?: string;
  trimWhitespace?: boolean;
  showBullet?: boolean;
}

export interface RowFormatting {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textColor?: string;
  backgroundColor?: string;
  fontSize?: string;
  alignment?: 'left' | 'center' | 'right';
  padding?: string;
  cssClass?: string;
}

// New interface for individual variables within a row
export interface RowVariable extends ReferenceOptions {
  formatProfileId?: string;
  id: string;
  name: string; // Variable name from data source
  label?: string; // Display label for the variable
  valueType: ValueType;
  formatting?: RowFormatting & {
    number?: NumberFormatting;
    date?: DateFormatting;
    link?: LinkFormatting;
    badge?: BadgeFormatting;
    progress?: ProgressFormatting;
    stringList?: StringListFormatting;
  };
  mappingListId?: string; // Reference to mapping list for value transformation
  // Template combining the raw and the mapped value, e.g. "${sourceValue} | ${displayValue}"
  // or "${displayValue} (${sourceValue}, ${textValue})". Only applied when the
  // mapping list resolves the value; mirrors the same option on table columns.
  displayFormat?: string;
}

// New interface for concatenation settings
export interface ConcatenationSettings {
  separator?: string; // Separator between variables
  prefix?: string; // Prefix for the concatenated value
  suffix?: string; // Suffix for the concatenated value
  link?: {
    enabled: boolean;
    // 'external' (default): urlTemplate with {field} placeholders, new tab.
    // 'page': an App Builder page as the target, parameters from the data row
    // (same semantics as linkColumns of the AG Grid table).
    linkType?: 'external' | 'page';
    urlTemplate: string; // Template for link URL with variable placeholders
    target?: '_blank' | '_self';
    pageId?: number | string;
    // Query parameter name -> field name of the data row
    params?: Record<string, string>;
    // Query parameter name -> fixed value, independent of the data row.
    // Needed for instance by a target page that has to know WHICH column to
    // filter on: the value is in the field, the column is on the link.
    constParams?: Record<string, string>;
  };
  copy?: {
    enabled: boolean;
    buttonText?: string;
  };
}

export interface TableRow {
  id: string;
  label: string;
  /**
   * Explanation on the field, visible on hover. In practice virtually every field carries one: it states
   * which tile and which raw columns the value comes from.
   */
  tooltip?: string;
  /** Offer the value for copying. For long technical identifiers, typing them out is not an option. */
  copyable?: boolean;
  // 0-based index of the label/value column pair the row belongs to.
  // If the value is missing the row lands in column 0 (previous behaviour).
  column?: number;
  // Replace single value with array of variables
  variables: RowVariable[];
  concatenation?: ConcatenationSettings; // How to combine variables
  icon?: string;
  formatting: RowFormatting & {
    number?: NumberFormatting;
    date?: DateFormatting;
    link?: LinkFormatting;
    badge?: BadgeFormatting;
    progress?: ProgressFormatting;
    custom?: CustomFormatting;
  };
}

// Group header above one or more label/value column pairs
export interface TableColumnGroup {
  label: string;
  span: number; // width in column pairs
}

export interface TableStyle {
  headerBackgroundColor: string;
  headerTextColor: string;
  rowBackgroundColor: string;
  rowAlternateBackgroundColor: string;
  borderColor: string;
  width: string;
  maxHeight: string;
  minRowHeight?: string;
  // Cell padding, e.g. "3px 8px" for a dense layout (default "12px 16px")
  cellPadding?: string;
  fontSize: string;
  labelFontSize: string;
  valueFontSize: string;
  labelHeaderTitle?: string;
  valueHeaderTitle?: string;
  showHeader?: boolean;
  tableTitle?: string;
  showTitle?: boolean;
  headerFormatMode?: 'default' | 'hide' | 'custom';
  titleIcon?: string;
  titleIconColor?: string;
  // Number of label/value column pairs side by side (default 1)
  columns?: number;
  // Share of the label column within a column pair, in percent (default 30).
  // Otherwise long labels wrap onto three lines in narrow tiles and inflate
  // the tile.
  labelColumnPercent?: number;
  // Header row above the column pairs; the sum of the spans may be smaller
  // than columns, and the remainder then stays without a header.
  columnGroups?: TableColumnGroup[];
}
