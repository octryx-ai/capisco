import { ColDef } from 'ag-grid-community';

// Define the FilterOperator enum first to ensure it's available for other types
export enum FilterOperator {
  AND = 'AND',
  OR = 'OR'
}

// New type for filter group
export enum FilterGroupType {
  GROUP = 'GROUP',
  CONDITION = 'CONDITION'
}

// Type Definitions
export interface ColumnFilter {
  column: string;
  operator: string;
  value: string;
  enabled: boolean;
  required?: boolean; // if true, must be satisfied before loading
  // Display name in the filter bar (can be renamed); empty = column name.
  label?: string;
}

export type RequiredFilterMode = 'all' | 'any';

export interface ColorRange {
  min: string;
  max: string;
  startColor: string;
  endColor: string;
}

export interface ColorStop {
  value: string;
  color: string;
  label?: string;
}

export interface ValueMapping {
  sourceValue?: string;
  sourceValues?: string[];
  displayValue: string;
  textValue?: string;
  customRenderer?: string; // 'flag', 'icon', 'badge', 'button', etc.
  /** Text on hover (t:key allowed), e.g. the full meaning of a short code shown in the cell. */
  tooltip?: string;
  customStyle?: { [key: string]: string }; // Custom CSS properties
  customClass?: string; // Custom CSS class
  action?: string; // Action to perform if clickable
  iconName?: string;
  iconColor?: string;
  backgroundColor?: string;
  textColor?: string;
  iconDisplayMode?: 'icon' | 'icon-text';
}

export interface ColumnConfig {
  formatProfileId?: string;
  field: string;
  title?: string;
  width?: string;
  minWidth?: number;
  flex?: number;
  sortable?: boolean;
  /** Server SQL null ordering; unset retains AG Grid ASC first / DESC last. */
  sortNulls?: 'grid' | 'database' | 'first' | 'last';
  filterable?: boolean;
  /** Filter eligibility is independent of grid visibility. */
  allowFilter?: boolean;
  /** Independent of the reference used to render a cell. */
  filterInput?: 'auto' | 'value' | 'reference';
  /**
   * The column filter in the grid header: a list of values to tick, text,
   * number or date. Unset/'auto' decides by mapping, renderer and the data
   * (utils/valuesFilter.chooseFilter).
   */
  filterKind?: 'auto' | 'values' | 'text' | 'number' | 'date';
  /** Published user presentation: default visible, optional, or never selectable. */
  audience?: 'default' | 'optional' | 'internal';
  hidden?: boolean;
  sticky?: boolean; // Pinned in AG Grid terms
  stickyPosition?: number;
  colorRange?: ColorRange;
  format?: string;
  filterOptions?: string[];
  dataType?: string; // 'string', 'number', 'date', 'datetime', 'boolean', 'timestamp'
  // Display format for date/timestamp (a pattern like 'dd.MM.yyyy HH:mm:ss');
  // empty = the previous default format.
  dateFormat?: string;
  /** Explicit display zone for offset/Z instants; naive source values retain their wall-clock digits. */
  timeZone?: string;
  /** false: a value converted to timeZone shows only the dateFormat, without the zone name after it. */
  showTimeZone?: boolean;
  // Decimal places for numbers/currency (e.g. 2 -> "0.00"); empty = as delivered.
  numberLocale?: string;
  decimals?: number;
  numberPrecision?: 'fixed' | 'currency';
  currencyField?: string;
  currencyCode?: string;
  currencyDecimals?: Record<string, number>;
  // Cell alignment ('left' | 'center' | 'right'); empty = default (left).
  align?: string;
  /** Comma-separated list of roles; empty = visible to everyone. */
  visibleRoles?: string;
  // Date filter options
  minValidYear?: string;
  maxValidYear?: string;
  minValidDate?: string;
  maxValidDate?: string;
  // Custom renderer options
  useCustomRenderer?: string; // 'mapping', 'flag', 'progress', 'rating', etc.
  valueMappings?: ValueMapping[];
  progressStartColor?: string;
  progressEndColor?: string;
  badgeBgColor?: string;
  badgeTextColor?: string;
  colorStops?: ColorStop[];
  /** Lower/upper bound of the colour scale; without one the stop values are absolute. */
  colorScaleMin?: string;
  colorScaleMax?: string;
  // Explicit reference presentation; absent preserves legacy renderers.
  referencePresentation?: 'compact' | 'plain';
  referenceLabel?: 'display' | 'text' | 'source';
  referenceLookup?: 'source' | 'source-or-label';
  mappingPrecedence?: 'reference' | 'local';
  // Mapping list options
  mappingListId?: string;
  /**
   * Template for the cell text, e.g. "${sourceValue} | ${displayValue}". For the placeholders see
   * DISPLAY_FORMAT_PLACEHOLDERS (fields from mapping_items).
   */
  displayFormat?: string;
  /** Separator for multi-value cells (e.g. " | "). */
  multiValueSeparator?: string;
  /** Wrap inside the cell, with an automatic row height. */
  wrapText?: boolean;
  /** Show the cell text in the viewer's language (machine translation, cached on the server). */
  translate?: boolean;
  /** Include the column in the CSV export. If the value is missing, it is exported. */
  exportable?: boolean;
}

export interface ActionSettings {
  showCheckbox: boolean;
  stickyCheckbox: boolean;
}

export interface FilterTag {
  column: string;
  columnDisplayName: string;
  type: string;
  value: any;
  valueTo?: any;
  valueFrom?: any;
  filterType?: string;
  operator?: string;
  label?: string;
  active?: boolean;
  source?: 'system' | 'ag-grid'; // distinguishes a system filter from an AG Grid filter
  /** Readable display of a grid predicate (including combined AND/OR); never executable SQL. */
  displayValue?: string;
  /** Original grid-owned model for presentation/debugging only; execution remains with AG Grid. */
  gridModel?: unknown;
}

// New types for saved filter sets
export interface SavedFilterItem {
  column: string;
  type: string;
  filterType: string;
  value: any;
  // Add additional fields for range filters
  valueTo?: any; // For range filters, store the "to" value
  valueFrom?: any; // For range filters, explicitly store the "from" value
  operator?: FilterOperator; // AND/OR operator for this filter (relation to next filter)
  // Add fields for grouping support
  groupType?: FilterGroupType; // Is this a condition or a group?
  groupId?: string; // ID for this group
  parentGroupId?: string; // ID of parent group if nested
  isGroupStart?: boolean; // Marks the start of a group
  isGroupEnd?: boolean; // Marks the end of a group
  groupOperator?: FilterOperator; // Operator for the group (AND/OR)
}

export interface SavedFilterSet {
  id: string;
  name: string;
  description?: string;
  filters: SavedFilterItem[];
  createdAt: string;
  updatedAt: string;
  bgColor: string;    // Make this required instead of optional
  textColor: string;  // Make this required instead of optional
  borderColor: string; // Make this required instead of optional
}

// Extended ColDef for AG Grid with custom properties
export interface ExtendedColDef extends ColDef {
  userProvidedParams?: {
    valueMappings?: ValueMapping[];
    progressStartColor?: string;
    progressEndColor?: string;
    badgeBgColor?: string;
    badgeTextColor?: string;
    colorStops?: ColorStop[];
    colorScaleMin?: number;
    colorScaleMax?: number;
    /** colour scale: the column's decimals and number locale for the shown value */
    decimals?: number;
    numberLocale?: string;
    // Explicit reference presentation; absent preserves legacy renderers.
  referencePresentation?: 'compact' | 'plain';
  referenceLabel?: 'display' | 'text' | 'source';
  referenceLookup?: 'source' | 'source-or-label';
  mappingPrecedence?: 'reference' | 'local';
  // Mapping list options
    mappingListId?: string;
    displayFormat?: string;
    multiValueSeparator?: string;
    wrapText?: boolean;
    [key: string]: any;
  };
}

// Define timeout type for debouncing
export type TimeoutId = ReturnType<typeof setTimeout>;

// Action Bar Types
export interface ActionButtonConfig {
  id: string;
  label: string;
  /** Icon before the text: a Lucide name or a FontAwesome class (e.g. "far fa-file-csv") */
  icon?: string;
  iconColor?: string;
  workflow: string;
  requiresSelection: boolean;
  multiSelectAllowed: boolean;
  bgColor: string;
  textColor: string;
  confirmationRequired: boolean;
  confirmationMessage?: string;
  // --- v2 (service pattern, all optional / backwards compatible) ---
  actionType?: 'workflow' | 'http' | 'write' | 'kv';
  httpUrl?: string;
  httpMethod?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  httpBodyTemplate?: string;
  showResponseDialog?: boolean;
  visibleRoles?: string;
  requestFields?: string; // JSON array [{name,label,type}] -> input dialog before execution; values via ${input.x}
  /**
   * A centrally maintained dialog from the dialog management. Takes precedence
   * over requestFields: the field list on the individual button only remains
   * so that pages already built keep working.
   */
  requestDialogId?: number;
  /**
   * A dialog that shows the result AFTER the run. Its fields bind into the
   * result via ${...}.
   */
  responseDialogId?: number;
  // --- Four-eyes approval: the action is submitted instead of executed; a
  // SECOND user holding approverRole approves it, the BACKEND executes ---
  requiresApproval?: boolean;
  approverRole?: string;
  // --- actionType 'write' (only meaningful together with requiresApproval -
  // execution runs server-side via DatasetWriteService) ---
  writeDatasetId?: number;
  writeTable?: string;
  writeOperation?: 'INSERT' | 'UPDATE' | 'DELETE';
  writeValuesTemplate?: string; // JSON with ${field}/${input.x} placeholders
  writeWhereTemplate?: string;
  // --- actionType 'kv' (Redis/DynamoDB via KeyValueService; a direct service
  // path, subject to the endpoint-side KV_WRITE policies) ---
  kvDatasourceId?: number;
  kvBodyTemplate?: string; // JSON like the kv/write request body, with ${...} placeholders
  // --- Fixed values this button passes to the workflow (a JSON object as
  // text). This is how several buttons drive the same workflow, each sending
  // a different argument, without ever needing a workflow of its own.
  workflowInput?: string;
  // --- Which fields of the selected rows are sent along. Empty = all.
  workflowFields?: string;
  // --- Visible, but not executable. For adopted actions whose target is not
  // (yet) writable - the reason is shown in the tooltip instead of letting the
  // click do nothing or produce an error.
  disabled?: boolean;
  disabledReason?: string;
}
