# Widgets: Data

Tables, lists, records, maps, graphs, conversations and object widgets that show query results.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[AG Grid Table](#ag-grid-table-aggrid) · [Approvals](#approvals-approvalpanel) · [Attachments](#attachments-document) · [Authorized context links](#authorized-context-links-contextlinks) · [Badge](#badge-badge) · [Big number](#big-number-bignumber) · [Boxplot](#boxplot-boxplot) · [Chart](#chart-chart) · [Chord](#chord-chord) · [Code viewer](#code-viewer-codeviewer) · [Comments](#comments-comment) · [Confusion matrix](#confusion-matrix-confusion) · [Content View Table](#content-view-table-contentviewtable) · [Conversation](#conversation-conversation) · [Country context](#country-context-countrycontext) · [Country history](#country-history-countryhistory) · [Distribution (histogram)](#distribution-histogram-histogram) · [Event timeline](#event-timeline-eventtimeline) · [External page](#external-page-iframe) · [Field/value table](#fieldvalue-table-keyvalue) · [Flow diagram](#flow-diagram-sankey) · [Funnel](#funnel-funnel) · [Gauge](#gauge-gauge) · [Graph](#graph-graph) · [Grid (heatmap)](#grid-heatmap-heatmap) · [Icon](#icon-icon) · [Image](#image-image) · [Indicator list](#indicator-list-signallist) · [JSON viewer](#json-viewer-jsonviewer) · [List](#list-list) · [Log view](#log-view-logview) · [Map (geo)](#map-geo-geomap) · [Object fields](#object-fields-objectfields) · [Parallel coordinates](#parallel-coordinates-parcoords) · [Pivot table](#pivot-table-pivot) · [Query monitor](#query-monitor-querymonitor) · [Record milestones](#record-milestones-recordtimeline) · [Record summary](#record-summary-recordsummary) · [Reference comparison](#reference-comparison-referencecomparison) · [ROC curve](#roc-curve-roc) · [Scatter plot](#scatter-plot-scatter) · [Service targets](#service-targets-servicetargets) · [Status timeline](#status-timeline-statetimeline) · [Telemetry value](#telemetry-value-telemetrystat) · [Time series](#time-series-timeseries) · [Timeline](#timeline-timeline) · [Trace view](#trace-view-traceview) · [Tree](#tree-tree) · [Value table](#value-table-delimitedtable) · [Waterfall](#waterfall-waterfall) · [Word cloud](#word-cloud-wordcloud)

## AG Grid Table (`aggrid`)

Full-featured data grid (AG Grid): sorting, column filters, saved personal views/column chooser, CSV export, formatted/mapped columns, link columns, row selection published to the page, and an action bar (workflow/http/four-eyes). Use it for order-management work lists and any multi-row result the user must search, select and act on. Use 'keyvalue' (or 'contentviewtable') for ONE record shown as label/value pairs (detail panel of the selected row); 'list' for a short read-only list of rows rendered as title/subtitle lines (mapping lists, recent items); 'contentviewtable' for a configured label/value detail card with per-row formatting, badges and links; 'pivot' for cross-tab aggregates, 'delimitedtable' for a single delimited text field.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``.

Data paths in priority order: 1) properties.queryName = named page query (recommended; central, shared; columns from the first row's keys; the query definition owns limit and placeholders). 2) component.dataset + properties.query = own SQL via /api/datasets/<id>/query (supports dataLimit, filter templates, defaultSystemFilters, serverPagination auto/always, 'load more'). 3) component.dataSource + properties.query = external data source, queried by the backend directly (viewer: page run endpoint with dataSourceKey; no dataLimit, no server mode). Without any source: sample rows in the editor, error text in the viewer. Own-query placeholders resolve against the PAGE selection window.capiscoSelectedRow (aggrid has no listenTo): a detail grid with 'WHERE order_id = ${order_id}' stays empty until another grid selects a row and reloads on every 'row-selected' from another component. Columns shown = columns of the executed result (not the dataset schema); columnConfigs only formats them.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `New AG Grid table` | Table title shown in the header bar. Accepts a t: translation key. Placeholders are resolved for display against the page selection (window.capiscoSelectedRow): ${field}, ${param.x}, ${filter.x}, ${input.x}, ${user.x}, ${tenant.field} (tenant name); additions whose placeholders are empty are dropped from the title. Empty = 'AG Grid table'. |
| `dataSource` | string |  | Key of an external data source (its external database name). Used only when no dataset is set: own SQL (properties.query) runs on that source, queried by the backend directly (viewer: POST /api/appbuilder/v2/pages/<id>/run with dataSourceKey). This path cannot do server-side filtering/paging and ignores dataLimit. Leave '' and use queryName or dataset. |
| `query` | string | `SELECT * FROM table` | Own SQL, used only with dataset or dataSource and only when queryName is empty. Placeholders (resolved with SQL literal quoting: numbers bare, text quoted/escaped, NULL for a present-but-null row field): ${field} = field of the page's selected row (window.capiscoSelectedRow, set by any grid), ${param.x} = URL page parameter, ${filter.x} = filter bar value, ${input.x} = action dialog input, ${user.username}, ${user.language}. If an unquoted ${param.x} or a ${field} has no value the query is NOT sent and the grid shows no rows; a quoted '${param.x}' and all ${filter.x}/${input.x} are optional (write e.g. ('${filter.status}' = '' OR status = '${filter.status}')). Filter templates/system filters are applied by wrapping: SELECT * FROM (<query>) base WHERE ... . createNew sets the placeholder 'SELECT * FROM table' - replace or clear it. |
| `pageSize` | string | `10` | Rows per page as string (parseInt); also the server-mode page size. Panel offers 10/20/50/100. |
| `columnConfigs` | json-object | `{}` | JSON string: object keyed by result column name (exact field/alias spelling) -> column config. Sparse: unlisted result columns are still shown with default formatting (but are not offered in the end-user column chooser). Invalid JSON = treated as {}. Header text: title (t: key allowed) else translated field label (field.<name>) else the name. |
| `filters` | json-array | `[]` | JSON string array of filter TEMPLATES (fields offered in the filter panel, optionally with preset values). Only effective on the own-query path (dataset/dataSource + query): templates with a value become WHERE conditions on the wrapped query. Templates with a value are also shown as active editable chips. IMPORTANT: with enforceRequiredFilters on (default) and no template marked required:true, ALL templates count as mandatory and the grid does not load until each has a value. |
| `showCheckbox` | string | `true` | 'true' = adds a '__checkbox__' column with a DECORATIVE check button (reads row.checked, click only logs). It does NOT select rows. createNew sets 'true'; set 'false' and use showRowSelector for real checkbox selection. |
| `stickyCheckbox` | string | `true` | 'true' = pin the decorative checkbox column left. |
| `enableRowSelection` | string | `true` | String 'true'/'false'. Panel-only: in the current code it only disables the rowSelectionMode select in the editor; the grid itself always allows selection (clicking a row always selects it and publishes it to the page). |
| `enableColumnResize` | string | `true` | Anything but 'false' allows resizing. |
| `enableColumnMove` | string | `true` | 'false' = columns cannot be dragged. |
| `enableSorting` | string | `true` | Anything but 'false' enables header sorting (per column also sortable). |
| `enableFilter` | string | `true` | Anything but 'false' enables AG Grid column-header filters (type from format/dataType: number, date, datetime/timestamp with time, boolean, else text). |
| `theme` | enum | `ag-theme-alpine` | Grid theme; unknown values fall back to ag-theme-alpine. Non-dark variants follow the app palette and dark mode. |
| `rowHeight` | string | `40` | Row height px as string. Default 40. |
| `headerHeight` | string | `40` | Header height px as string. Default 40. |
| `animateRows` | string | `true` | Anything but 'false' animates row changes. |
| `pagination` | string | `true` | String; anything but 'false' shows AG Grid's pager (browser mode). In server mode a separate pager is shown instead. |
| `maxHeight` | string | `500` | Grid height cap in px (string, parseInt). Default 500. |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query (POST /api/datasets/<id>/query). Takes precedence over dataSource. Ignored when queryName is set. Only this path supports server-side filtering/sorting/paging (serverPagination) and 'load more'. Picking a dataset in the panel with an empty query fills query from the dataset definition (VIRTUAL: its SQL; STATIC: SELECT * FROM <table>). |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Recommended data path for order lists: when set it REPLACES dataset/dataSource/query; rows come from the central page-query store (one request per query for all widgets), columns are derived from the first row's keys. Filter templates, system filters, dataLimit and serverPagination do not modify that query (the query definition owns SQL, placeholders and row limit); use ${filter.x}/${param.x} inside the named query instead. |
| `dataLimit` | string |  | Row limit for the own-query dataset path (positive integer as string). Empty = build default REACT_APP_TABLE_ROW_LIMIT, else no client limit (server cap dataset.query.max-rows, default 20000). When the result is cut off the grid says 'at least N' and offers 'load more' (limit x5 per click, max 20000) or 'show all rows' (switches to server mode). Ignored for queryName and dataSource. |
| `autoLoad` | string | `true` | 'false' = do not load on mount (the user loads via refresh or by applying filters). Anything else = load automatically. Even with 'false' the grid loads if its query contains ${param.x} placeholders and ALL of them have values (context navigation). With queryName it only suppresses this grid's own trigger; rows still appear whenever the page query has data. |
| `serverPagination` | enum | `auto` | Server-side filter/sort/paging for the own-query DATASET path only. 'auto' (default/empty): browser filtering until a load reports more rows than dataLimit, then server mode. 'always'/'true': always server mode. 'never'/'false': always browser over the loaded rows. In server mode the base query is wrapped with WHERE/ORDER BY/LIMIT OFFSET built from AG Grid column filters, a separate pager above the grid is shown and AG Grid's own pager is off. Not available for queryName or dataSource (falls back to browser with a notice). |
| `countMode` | enum | `capped` | Server mode total count: 'capped' counts up to countCap then shows 'more than N'; 'exact' counts everything within countBudgetMs; 'off' no count query (pager only knows if a next page exists). |
| `countCap` | string | `10000` | Cap for countMode 'capped' (positive integer as string). Fallback: window.__APP_TABLE_COUNT_CAP__, then 10000. |
| `countBudgetMs` | string | `1000` | Time budget in ms for the count query; slower counts are cancelled and the total is omitted for this query. Fallback: window.__APP_TABLE_COUNT_BUDGET_MS__, REACT_APP_TABLE_COUNT_BUDGET_MS, then 1000. |
| `columnOrder` | json-array |  | JSON string array of field names: preferred column order. Listed fields that exist in the result come first in this order, the rest follow in result order. Without it the key order of columnConfigs is used. End users' personal views can still reorder. |
| `linkColumns` | json-object |  | JSON string: object keyed by column name -> link config; the cell becomes a link (its text stays the formatted / mapped value). Empty cells get no link. Two forms: INTERNAL (pageId) opens /appbuilder/<pageId>/view?<param>=<row value> in the same tab by default; EXTERNAL (url) opens a URL template in a new tab by default. Clicking a link does not change the selection. |
| `defaultSystemFilters` | json-array |  | JSON string array of filters applied as active, user-editable chips when the Default view opens (typically a relative time window). Same item shape as filters (column, operator, value, valueTo, enabled, type, label); the panel writes timestamp defaults as operator 'between' with a relative value. Only effective on the own-query path. '${tenant.own}' resolves to the user's tenant. |
| `filterableFields` | json-array |  | JSON string array of field names allowed as filter fields (allow-list). Empty/unset = every configured, non-hidden, permitted column plus columns named in filters. Columns with filterable:false / allowFilter:false or failing visibleRoles/visibleGroups are always excluded. Invalid JSON = no fields. |
| `requiredFilterMode` | enum | `all` | With required templates: 'all' = every required template needs a value, 'any' = one is enough. |
| `enforceRequiredFilters` | string | `true` | String; 'false' disables the mandatory-filter gate; anything else enforces it (see filters). |
| `showFilterPanel` | string | `false` | 'true' = show the filter/tab panel (saved views tabs, system filter chips, add filter) to end users on the published page. Default hidden in the viewer (always visible in the editor). AG Grid column-header filters are independent of this. A filterbar widget in table mode (displayMode 'table', targetComponentId = this grid's id) can host these controls instead. |
| `compactFilters` | string | `false` | 'true' = in the viewer, the filter panel is collapsed into a <details> summary showing the active filters. |
| `rowSelectionMode` | enum | `multiple` | AG Grid selection mode. 'multiple' allows Ctrl/Cmd/Shift-click and checkbox multi-select; a plain click always replaces the selection. |
| `suppressRowClickSelection` | string | `false` | 'true' = AG Grid does not select on row click (passed to AG Grid). Note the grid's own capture-phase click handler still selects and publishes the row. |
| `showRowSelector` | string | `false` | 'true' = adds a real AG Grid selection checkbox column (with header select-all). Use this for multi-select actions. |
| `stickyRowSelector` | string | `false` | 'true' = pin the row selector column left. |
| `rowSelectorWidth` | string | `50` | Width px of the row selector column, clamped 32-96. |
| `checkboxWidth` | string | `60` | Width px of the decorative checkbox column, clamped 32-96. |
| `selectionParam` | string |  | Page URL parameter name (^[A-Za-z][A-Za-z0-9_-]{0,39}$) that the selected row writes (single selection). Other widgets then use ${param.<name>}; the value survives reload and the grid re-selects the matching row after data loads. Viewer only. |
| `selectionParamField` | string |  | Row field whose value is written to selectionParam. Empty = same name as selectionParam. If the row has no such field nothing is written. autoSelectSingleRow 'true' (property) selects the only row of the grid by itself, as a click would. |
| `rowClickEventName` | string |  | Optional extra document CustomEvent fired on row click with detail {data: row, componentId}. 'row-selected' is ignored here (that event is always sent by the selection logic). |
| `showSelectedRowInfo` | string | `false` | 'true' = small debug strip 'Selected row: N fields'. |
| `showActionBar` | string | `false` | 'true' = render the action bar (actionButtons) above the grid. Without it actionButtons are not shown. |
| `compactActions` | string | `false` | 'true' = action bar collapsed in a <details> 'Actions · N selected'. |
| `actionButtons` | json-array |  | JSON string array of action buttons shown in the action bar (needs showActionBar 'true'). Click flow: role check (visibleRoles) -> selection check -> request dialog (requestDialogId, else requestFields) -> confirmation -> execute. Execution: requiresApproval -> submit a four-eyes request (POST /api/approvals {pageId, componentId, buttonId, rows, inputs, params, filters}; the BACKEND later executes the button config stored in the saved page layout, and a workflow button runs with the input the server built when the request was raised - row, inputs, workflowInput with ${param.x}/${filter.x}/${input.x}/${field}/${user.username} filled - which the approver sees in the queue); actionType 'http' -> fetch; anything else -> run the workflow named in 'workflow'; a run that pauses (approval, timer) shows an info dialog saying what it waits for, not 'Finished'. Invalid JSON = no buttons. |
| `rowActions` | json-array |  | JSON string array of small buttons shown in every row, in an extra column pinned to the right (not exported, not in the column chooser or saved views; independent of showActionBar). A click first makes exactly that row the page selection, the same way a row click does (window.capiscoSelectedRow/Rows, capiscoSelectedRowOwner = this grid's id, row-selected, selectionParam) - so a formbuilder with context.selection.owner = this grid id sees it - and then, with drawerId, dispatches appbuilder-open-drawer {target: drawerId, data: row}. Invalid JSON = no column; items without id or label are skipped; at most 6. |
| `paginationPageSizes` | json-array |  | JSON string array of page-size options for the pager selector, e.g. '[25,50,100]' (1-500; pageSize is added automatically). Invalid = AG Grid default selector. |
| `paginationAutoPageSize` | string | `false` | 'true' = AG Grid derives page size from the height (browser mode only). |
| `heightMode` | enum | `fixed` | 'fixed' = height maxHeight; 'adaptive' = fit rows of one page incl. footer, max maxHeight; 'content' = fit loaded rows, max maxHeight; 'viewport' = fill the remaining work area, max adaptive height. |
| `domLayout` | enum | `normal` | AG Grid domLayout. |
| `selectionTone` | enum |  | 'quiet' = subtle selected-row background. |
| `titleIcon` | string |  | Icon name shown before the title (Lucide name / FontAwesome class). |
| `titleIconColor` | string | `#4a5058` | Title icon color. |
| `csvSeparator` | string | `;` | CSV export separator (';', ',', '\t', '\|'). |
| `csvCharset` | enum | `UTF-8` | CSV encoding; UTF-8-BOM for Excel. |
| `csvExportColumns` | enum | `visible` | 'all' = all permitted exportable columns, else visible ones only. exportable:false / internal columns are never exported. |
| `csvColumnHeader` | enum | `label` | Header row shows column label or technical field name. |
| `csvListMapped` | string | `true` | 'false' = export raw codes instead of mapped labels. |
| `csvIncludeHeaders` | string | `true` | 'false' = no header row. |
| `pageId` | string |  | Page id under which personal views/filters are stored. Normally not needed (taken from the rendered page / window.appBuilderPageId). |
| `_reloadTimestamp` | string |  | Internal: the editor's 'Reload the table' button writes Date.now(); any change forces a reload. Do not set by hand. |
| `showSummary` | boolean | `false` | true/'true' shows the row and column count ('30 rows · 20 columns') next to the title. Default off: the count is the tooltip of the title. A lower bound ('at least N rows' when not all rows were loaded) is always shown because it is a warning. Panel: 'Summary line under the title'. |

**Events:** emits `row-selected (document; detail {data: leading selected row or null when cleared, componentId}) - also sets window.capiscoSelectedRow, window.capiscoSelectedRows, window.capiscoSelectedRowOwner, window.capiscoSelectionPageId`, `rows-selected (document; detail {data: all selected rows, componentId})`, `<rowClickEventName> (document; detail {data: clicked row, componentId}) when configured`, `appbuilder-data-changed (detail {source: button id}) after a successful http action or a finished workflow action - every grid on the page reloads`, `appbuilder-approvals-changed after an approval request was submitted`, `appbuilder-query-refresh (detail {componentId}) when it starts loading`, `assistant-context-changed on selection changes`, `page URL parameter <selectionParam> when configured`, `appbuilder-open-drawer (document; detail {target: drawerId, data: row}) after a rowActions button with drawerId selected its row`; listens to `row-selected from another component: reloads if its own query contains row placeholders ${field} (not param./filter./input.)`, `appbuilder-filters-changed (filter bar): reloads`, `appbuilder-data-changed: reloads`, `appbuilder-approvals-changed: refreshes pending-approval badges on four-eyes buttons`.

**Pitfalls:**

- Almost every boolean/number is a STRING: 'true'/'false', '25'. Most toggles are 'anything but "false" is on' (pagination, enableSorting, enableFilter, enableColumnResize, animateRows, autoLoad, enforceRequiredFilters); opt-in toggles need exactly 'true' (showActionBar, showFilterPanel, showRowSelector, showCheckbox, compactActions, compactFilters).
- columnConfigs, columnOrder, linkColumns, filters, defaultSystemFilters, filterableFields, paginationPageSizes and actionButtons are JSON stored as STRINGS; inside actionButtons, workflowInput and requestFields are again JSON strings (double-escaped). Invalid JSON silently drops the whole feature.
- createNew sets showCheckbox 'true', which adds a decorative check column that does NOT select rows. For multi-select with checkboxes set showCheckbox 'false' and showRowSelector 'true'.
- createNew sets query 'SELECT * FROM table'. With queryName the query is ignored, but with a dataset it would run as-is; clear it or write real SQL.
- actionButtons are invisible unless showActionBar is 'true'. A button starts a workflow; the retired actionType 'write' and 'kv' only work with requiresApproval:true (executed by the backend after approval). Approval requests reference componentId+buttonId in the SAVED page layout, so ids must be stable and the page saved/published.
- The editor's default new button has bgColor 'transparent' and textColor '#ffffff' - with a transparent background textColor is applied, giving white text on a light surface. Omit textColor unless bgColor is a real color.
- With queryName, filter templates, defaultSystemFilters, required-filter gating, dataLimit and serverPagination have no effect on the data (they only act on the own-query dataset path). Put ${filter.x}/${param.x} into the named query instead; AG Grid column filters still filter the loaded rows in the browser.
- Filter templates without any required:true are ALL mandatory while enforceRequiredFilters is on: the own-query grid will not load until every template has a value. Mark the optional ones explicitly or set enforceRequiredFilters 'false'.
- format wins over dataType for display AND filter type. format 'currency' renders the configured currencyCode in the UI language's number format (without a code: a plain number with 2 decimals) and gets a TEXT filter; for multi-currency amounts use format 'number' + numberPrecision 'currency' + currencyField. format 'percent' shows value/100 as percent (12.5 -> 12.5%).
- datetime/timestamp columns without dateFormat display a UTC ISO-like string ('2026-10-28 13:45:00'), ignoring timeZone. Set dateFormat (and timeZone) explicitly for local display.
- Column keys are hidden/sticky/width/flex - there is no hide/pinned/customRenderer at column level (customRenderer exists only inside valueMappings items; the column key is useCustomRenderer).
- Unconfigured result columns are shown but cannot be toggled in the end-user column chooser; only columns present in columnConfigs (and permitted) are offered. Internal/optional columns stay available as row context for links, selection and actions.
- External link urls substitute ${field} with SQL-literal rules: numbers are inserted bare, text values get single quotes ('C-1'). Use numeric ids in external URLs or build the URL in the query.
- Own-query SQL with an unquoted ${param.x} or a ${field} that has no value is not sent at all; the grid just shows no rows (no error). A detail grid driven by another grid's selection therefore starts empty by design.
- enableRowSelection 'false' does not disable selection at runtime; clicking a row always selects it and replaces the page selection (row-selected) - avoid putting two independent master grids on one page.
- Server mode (serverPagination) needs component.dataset; it falls back to browser filtering with a notice for dataSource, named queries, untranslatable column filters, or datasets spanning several sources.
- rowActions buttons do nothing but select their row unless drawerId is set; the drawer id is a CONTAINER id (presentation 'drawer'), not a widget id.

Minimal example:

```json
{
  "id": "aggrid-1",
  "type": "aggrid",
  "content": "Orders",
  "dataSource": "",
  "properties": {
    "queryName": "orderList",
    "query": "",
    "pageSize": "25",
    "columnConfigs": "{}",
    "filters": "[]",
    "showCheckbox": "false",
    "stickyCheckbox": "false",
    "enableRowSelection": "true",
    "enableColumnResize": "true",
    "enableColumnMove": "true",
    "enableSorting": "true",
    "enableFilter": "true",
    "theme": "ag-theme-alpine",
    "rowHeight": "40",
    "headerHeight": "40",
    "animateRows": "true",
    "pagination": "true",
    "maxHeight": "500"
  }
}
```

## Approvals (`approvalpanel`)

Lists pending workflow approvals the logged-in user may decide (GET /api/workflow/approvals/actionable) with Approve/Reject and an optional comment; each request shows its title, description and a short input summary (the approval node's summaryFields, otherwise the first scalar inputs). Use it on work queues/dashboards where approvers act; it does not show dataset rows.

Data comes from the workflow approval service, not from a query. Editor shows one sample entry.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Open approvals` | Panel title: plain text or a 't:key'; empty = translated 'Open approvals'. |
| `refreshSeconds` | number | `60` | Real number: auto refresh interval in seconds; 0 = off; values below 10 are raised to 10. |
| `maxItems` | number | `10` | Real number: max approvals shown (default 10). |
| `summaryLimit` | number |  | Real number 1..12: summary fields shown per request. Empty = every field the workflow lists in summaryFields (up to 12; without summaryFields the first 5 inputs). A decision reloads the grids and page queries of the page. |

**Pitfalls:**

- Title, description and summary come from the workflow's approval node (title/description may use ${path} placeholders), not from this widget.

Minimal example:

```json
{
  "id": "approvals",
  "type": "approvalpanel",
  "content": "Open approvals",
  "properties": {
    "refreshSeconds": 60,
    "maxItems": 10
  }
}
```

## Attachments (`document`)

File attachments for one business object (order, event): list with download, optional upload and delete, stored in Capisco's own database (/api/attachments) keyed by the same (entityKey, entityValue) pair as comment. Use comment for text notes, image for showing a picture by URL.

GET /api/attachments?key=&value= (list: filename, sizeBytes, uploadedBy, uploadedAt), POST multipart {key, value, file}, GET /api/attachments/<id>/content (download), DELETE /api/attachments/<id>. Nothing loads in the editor.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Attachments` | Title. 't:key' and ${column}/${param.x} allowed. Empty = no title. |
| `entityKey` | string | `record_id` | Object type key, e.g. 'order_id' (use the same as the comment widget). Empty = nothing loads. |
| `entityValue` | string | `${param.record_id}` | Object value template: ${param.x}, ${column} of the selected row (listenTo), ${filter.x}, ${input.x}. Unresolved -> 'Please select a row', no upload. |
| `showUploadButton` | boolean | `true` | String; anything but 'false' shows 'Add file' (only once entityValue is resolved). |
| `deletable` | boolean | `true` | String; anything but 'false' shows a delete button on every attachment. |
| `allowedExtensions` | string |  | Comma list of extensions WITHOUT dot, case-insensitive, e.g. 'pdf,png,jpg,eml'. Empty = all. Checked client-side before upload. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${column} in entityValue (re-read on row-selected and every 1 s). Empty = 'capiscoSelectedRow'. |

**Events:** emits none; listens to `row-selected (also polls listenTo every 1 s)`.

**Pitfalls:**

- createNew defaults ('record_id' / '${param.record_id}') must be changed for detail pages.
- allowedExtensions entries with a dot ('.pdf') never match - write 'pdf'. Files without extension are rejected when a list is set.
- deletable shows delete for ALL attachments, not only the user's own (server-side rules may still refuse).

Minimal example:

```json
{
  "id": "order-files",
  "type": "document",
  "content": "Attachments",
  "properties": {
    "entityKey": "order_id",
    "entityValue": "${param.order_id}"
  }
}
```

## Authorized context links (`contextlinks`)

Row of permission-checked links from the ONE selected record to other App Builder pages (e.g. 'Open customer', 'Orders of this customer'). Links appear only for pages the viewer may open. Use recordsummary field.link for a link on a value, aggrid linkColumns for links in a table.

Needs an actual single-row selection on THIS page (window.capiscoSelectedRows has exactly 1 row, set by a grid/list on the same page).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `t:contextLinks.contextTitle` | Title; 't:' allowed. Empty = default 'context' title. |
| `listenTo` | string | `capiscoSelectedRow` | Selection variable (default 'capiscoSelectedRow'). Its plural variable (<name>s) must hold exactly one row. |
| `links` (required) | json-array | `[]` | JSON string, max 8 links. |
| `followParam` | string |  | Page parameter name: while it has a value the links read the page parameters (params map link parameters to parameter names) and show without a selected row. |
| `selectionComponentId` | string |  | Optional id of the grid whose selection counts (window.capiscoSelectedRowOwner must match). Empty = any widget on the page. |
| `queryName` | string |  | Optional: take the record from this named query instead of the selection. The single-selection requirement still applies. |

**Events:** emits none; listens to `row-selected`, `assistant-context-changed`.

**Pitfalls:**

- Shows nothing without a single-row grid selection on the same page - it does not work on detail pages that only have ${param.x}; use recordsummary field.link there.
- Links to pages the user cannot view are silently omitted (checked via /permissions/mine).
- A param whose source value is empty makes the link disappear unless it is not in requiredParams.

Minimal example:

```json
{
  "id": "order-links",
  "type": "contextlinks",
  "content": "Related",
  "properties": {
    "links": "[{\"label\":\"Customer\",\"pageId\":14,\"params\":{\"customer_id\":\"customer_id\"}}]"
  }
}
```

## Badge (`badge`)

Status chip (pill) that maps ONE raw value (status code, priority, decision) to text, colour and icon via a JSON mapping. Use it for a single coloured status next to a header; use recordsummary fields with display 'badge' when the status is one of several facts, aggrid cell styling for status columns in tables.

**Data:** a page query (property `queryName`), one row. Columns: ``.

Row source: 1) queryName -> first row; 2) component.dataset + query -> first row of own SQL (limit 1); 3) the selected row (listenTo, updated on row-selected detail.data). Editor without data shows a sample row.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback value template when field and valueTemplate are empty. |
| `field` | string |  | Column of the row whose value is looked up in mapping. Takes precedence over valueTemplate. |
| `valueTemplate` | string |  | Template for the raw value when field is empty, e.g. '${status}' or '${status}_${channel}', {{...}} too; result is trimmed. |
| `mapping` | json-object | `{"*":{"text":"Unknown","color":"#656c7a"}}` | JSON string: raw value -> {text, color, icon, background}. Key '*' = default for unmapped values. Short forms: {"01":"Rejected"} (text) or {"01":"#c02f2f"} (colour). Invalid JSON = no mapping (raw value shown in defaultColor). |
| `variant` | enum | `soft` | soft = tinted background (default), solid = filled with white text, outline = border only. |
| `size` | enum | `md` | Chip size (font 11/12/14 px). |
| `defaultColor` | string | `#656c7a` | Colour when the mapping entry has none (default '#656c7a'). |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query. Fallback path; prefer queryName. |
| `defaultIcon` | string |  | Icon when the mapping entry has none. |
| `defaultText` | string |  | Text when the value is empty AND no mapping entry (incl. '*') has a text. 't:' allowed. |
| `tooltip` | string |  | Hover text; 't:key' and ${column}/${param.x} of the row allowed. |
| `queryName` | string |  | Named page query whose FIRST row is the data context. Empty/unknown = own SQL or the selection. |
| `query` | string |  | SQL of the widget's own query, run against component.dataset via POST /api/datasets/<id>/query. Placeholders: ${column} of the selected row (listenTo), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}, {{...}} (SQL-escaped). Only used when queryName is empty or names no existing page query. Only the first row is used. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (data context when neither queryName nor own SQL is set; also ${column} in the own SQL). Empty = 'capiscoSelectedRow' (row last selected in any aggrid/table/list). |

**Events:** emits none; listens to `row-selected (detail.data becomes the row)`, `appbuilder-filters-changed`, `appbuilder-data-changed`, `named query updates`.

**Pitfalls:**

- Keys are matched as exact strings: a numeric column value 1 matches key "1", not "01".
- The createNew mapping has '*': 'Unknown', so an EMPTY value shows 'Unknown' and defaultText is never used; remove the '*' text if empty should show defaultText.
- The soft tint needs a 6-digit hex colour; 'red' or '#c00' gives a transparent background.
- queryName naming a query that does not exist silently falls back to the selection.
- Mapping texts accept 't:key' but no ${} placeholders.

Minimal example:

```json
{
  "id": "badge-status",
  "type": "badge",
  "properties": {
    "queryName": "orderDetail",
    "field": "status",
    "mapping": "{\"OPEN\":{\"text\":\"Open\",\"color\":\"#a2670f\"},\"CLOSED\":{\"text\":\"Closed\",\"color\":\"#1c7a52\"},\"*\":{\"text\":\"Unknown\",\"color\":\"#656c7a\"}}"
  }
}
```

## Big number (`bignumber`)

Key-figure tile with a large formatted hero number (compact 12,9K, percent, integer...), a coloured comparison delta (vs. a compare column or the previous history point) and an optional sparkline of the last 12 points, plus a table toggle. Use it for headline figures that need formatting/comparison/history; use stat for plain counters with icon/click, gauge for value vs. limit/target, sparkline for a standalone trend line, progress for a share of a maximum.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Rows: 1) queryName (named page query); 2) component.dataset + properties.query (own SQL, limit dataLimit, ${column} from the listenTo row). Value precedence: valueField (agg) -> numeric properties.value -> last history point. Comparison: compareField of row[0] -> second-to-last history point. History: rows with numeric trendField, sorted by timeField ascending, last 12 points.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback caption when label is empty. |
| `label` | string | `Big number` | Caption (tile title). 't:key', ${column} of the first row, ${param.x}, {{...}} allowed. Empty = content. |
| `description` | string |  | Optional quiet line under the caption, e.g. 'Last 30 days'. Empty or blank = no extra line. 't:key' allowed (no ${} placeholders). |
| `queryName` | string |  | Named page query (preferred). When it exists, query/dataset are ignored. |
| `query` | string |  | SQL of the widget's own query, run against component.dataset via POST /api/datasets/<id>/query. Placeholders: ${column} of the selected row (listenTo), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}, {{...}} (SQL-escaped). Only used when queryName is empty or names no existing page query. |
| `valueField` | string |  | Column holding the value. Empty = numeric properties.value, else the last sparkline point. |
| `agg` | enum | `first` | Aggregation over ALL rows of the query (utils/aggregate.ts): 'first' = value of the first row (default); 'sum' / 'avg' / 'min' / 'max' = over the numeric values of valueField (non-numeric/null values are skipped; "1'234", "12,5" are parsed); 'count' = rows where valueField is not null/undefined (without valueField: all rows - stat only); 'countTrue' / 'countFalse' = rows whose valueField is true/'true' resp. false/'false' (case-insensitive; 1/0, 'Y'/'N' do NOT count). No numeric value at all -> no value ('-'). In bignumber EVERY aggregate (also count) needs valueField. 'ratio' = sum of valueField / sum of denominatorField (a share over several rows, e.g. one per tenant). |
| `value` | string |  | Fixed value / template (${column} of row[0], ${param.x}, {{...}}, 't:key'); must resolve to a NUMBER ("1'234", '12,5' parsed), otherwise ignored. Used only when valueField is empty or there are no rows. |
| `format` | string | `compact` | Hero number format, in the number style of the UI language's locale (e.g. English 1,284.5; French 1 284,5). compact = 1,284 / 12.9K / 4.2M / 1.1B in English, the locale's own abbreviations elsewhere (decimals apply from 10,000; below 10 a non-integer shows 2 decimals); integer = rounded, thousands separators; decimal = fixed decimals; percent = value is a SHARE 0-1 (0.042 -> 4.2%); percent_raw = value already in percent (4.2 -> 4.2%); delta = signed percent of a share; number = 0 or 2 decimals (or numberLocale formatting). Panel offers number/compact/integer/decimal/percent. Also a format text of the chart vocabulary: duration:ms \| duration:s (850 ms, 1.2 s, 3.5 min) and currency:CCC[:N]; the widget editor writes duration this way and currency as number/decimal + unit. |
| `decimals` | number | `1` | String: decimals 0-8 for compact/decimal/percent (and number/integer with numberLocale). Empty/invalid = 1. |
| `unit` | string |  | Text after the hero number (EUR, ms). 't:key' and placeholders allowed. |
| `compareField` | string |  | Column of row[0] with the comparison value. Empty = second-to-last history point. Delta shown as relative % (+ absolute in brackets) when the comparison is non-zero, else absolute. With agg other than 'first' the comparison is aggregated over all rows like the value (sum, avg, ratio ...). |
| `compareLabel` | string | `vs. previous period` | Text beside the delta ('vs. previous period'). 't:key' and placeholders allowed. |
| `trendField` | string |  | Column with the history values (sparkline + table toggle). Empty = no history; then the comparison needs compareField. |
| `timeField` | string |  | Column to sort the history by (ascending); dates or strings. Empty = row order (then the LAST rows form the sparkline). With agg other than 'first' the rows of one point in time are combined first (e.g. one row per tenant and month: sum, or the ratio of the sums with trendDenominatorField). |
| `showSparkline` | boolean | `true` | String; only 'false' hides the sparkline (empty/'true' = shown; needs >= 2 history points). The history still drives the comparison when hidden. |
| `invertDelta` | boolean | `false` | String 'true' = a rise is bad (red), for refund amounts/losses. Default 'false' = rise green. |
| `dataLimit` | number | `1000` | String: max rows for the OWN SQL (default 1000). Ignored with queryName. |
| `listenTo` | string |  | Window variable holding the selected row, only for ${column} placeholders in the own SQL. Empty = 'capiscoSelectedRow'. |
| `showAbsoluteDelta` | boolean | `true` | String; 'false' shows only the % change, without the absolute difference in brackets. With a comparison of 0 (no % possible) the absolute difference is still the change shown. |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query. Fallback path; prefer queryName. |
| `numberLocale` | string |  | BCP-47 locale (e.g. 'fr-FR', 'en-US'); used only for format number/integer/decimal via Intl.NumberFormat. Invalid locale -> error in the tile. |
| `formatProfileId` | string |  | Id of a format profile of the page presentation (themeTokens.formatProfiles) with format 'number'; supplies format/decimals/numberLocale for keys NOT set locally. Unknown id or non-number profile -> error 'Choose an available numeric field format'. |
| `compareDenominatorField` | string |  | agg 'ratio' only: column whose sum divides the sum of compareField (the comparison period's denominator). Empty = denominatorField. |
| `trendDenominatorField` | string |  | agg 'ratio' with a history: column whose sum per point in time divides the trendField sum. Empty = denominatorField. Lets the hero value be e.g. y_cur/adv_cur while the sparkline is y/adv per month. |
| `denominatorField` | string |  | Column whose sum divides the sum of valueField when agg is 'ratio'. |

**Events:** emits none; listens to `row-selected (own SQL re-runs if the resolved SQL changed)`, `appbuilder-filters-changed`, `appbuilder-data-changed`, `named query updates (queryName)`.

**Pitfalls:**

- agg 'count' needs valueField here (count of non-null valueField); without valueField the aggregate is skipped.
- With agg 'first' the value is rows[0] - order the query so the wanted row comes first (e.g. ORDER BY day DESC), while the sparkline sorts by timeField itself.
- format 'percent' expects a share 0-1; a value already in percent (4.2) needs 'percent_raw', else it shows 420%.
- createNew sets format 'compact' and decimals '1' locally, so a formatProfileId's format/decimals only take effect after those keys are removed (panel 'reset').
- A non-numeric properties.value (e.g. 'n/a') is ignored - the tile shows 'No value'.
- History is capped to the last 12 points (a note says so).
- Value, delta and sparkline sit at the top of the tile. In a short tile (e.g. 118px) the gaps between them shrink to 2px so the sparkline keeps at least 22px; below that it is left out rather than cut.

Minimal example:

```json
{
  "id": "bignumber-1",
  "type": "bignumber",
  "properties": {
    "label": "Open orders",
    "queryName": "orderList",
    "valueField": "order_id",
    "agg": "count",
    "format": "integer"
  }
}
```

## Boxplot (`boxplot`)

Tukey boxplots (Q1-Q3 box, median, whiskers to 1.5 IQR, outlier points) of one numeric column, optionally one box per group, computed from raw rows. Use boxplot to compare spreads across groups (e.g. handling time by team); histogram for the full shape of one distribution.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Send raw values, not pre-computed quartiles. Groups without valid values are dropped (counted). Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Boxplot` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Boxplot'. createNew sets 'Boxplot'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `groupField` | string |  | Optional group column. Empty -> one box (in the builder preview it falls back to the sample column 'kanal'). |
| `valueField` (required) | string |  | Numeric column. Empty -> 'duration' (sample column). |
| `dataLimit` | number | `20000` | Stored as string (e.g. '20000'), parsed with parseInt; unparsable -> 20000. Own query row limit only. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. valueField -> 'duration'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Group order is first appearance in the data - ORDER BY the group column for a stable order.

Minimal example:

```json
{
  "id": "boxplot-1",
  "type": "boxplot",
  "content": "Handling time",
  "properties": {
    "queryName": "closedOrders",
    "valueField": "handling_hours"
  }
}
```

## Chart (`chart`)

General x/y chart (bar, line, area, pie) for one or more numeric series over a category or time axis, with an optional second y axis (y2Fields) e.g. volume bars + rate line. Rendering options for analysis: lying bars, step lines, 100 %/stream stacks, donut, log axis and bounds, x sort and label rotation, value labels, zoom (drag/brush), rich tooltip with total, format per series, stable colours per value across the page, band (usual range), thresholds, reference areas, event markers, export (PNG/CSV/Excel) and a click event for drill to detail. Use chart for comparisons/trends with axes; use sparkline for a word-sized trend next to a figure, bignumber/stat for one headline value, histogram for the distribution of raw values, heatmap/pivot for two category dimensions.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``.

Paths: 1) queryName (named page query; unknown name -> falls back to 2). 2) component.dataset + properties.query. The chart's own SQL differs from the other chart widgets: it is resolved with substituteVarsSql only, so {{...}} bindings are NOT resolved; ${field} (listenTo row), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key} are. While a required placeholder has no value (a ${field} the selected row does not carry, an unquoted ${param.x} that is missing) the chart does not query and shows 'Please select a row'; ${filter.x}/${input.x} never block (quote them: ('${filter.x}' = '' OR col = '${filter.x}')). WIDE format (default): one row per x value, one column per series -> xField + yFields. LONG format: one row per (x, series) as GROUP BY returns it -> xField + seriesField + valueField; the widget pivots it, yFields is then ignored, series names come from the data (order of first appearance). Example long rows: {day:'2026-10-01', decision:'REJECTED', cnt:12}, {day:'2026-10-01', decision:'APPROVED', cnt:80} with xField='day', seriesField='decision', valueField='cnt'. Values arriving as strings (Postgres NUMERIC) are converted for listed yFields/y2Fields and for valueField. Reloads on row-selected (if resolved SQL changed), appbuilder-filters-changed and appbuilder-data-changed (forced). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `New chart` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> ''. The title also resolves ${field} placeholders from the listenTo row (an addition like ' - Country: ${customer_country}' disappears with its label while no row is selected), ${param.x}, ${filter.x}, ${input.x}, ${user.x}, ${tenant.field} (tenant name). No {{...}}. createNew sets 'New chart'. |
| `chartType` | enum | `bar` | Mark type for the left-axis series. Any other value renders as bar. 'pie' uses only the FIRST y series and xField as slice names (max 6 slices, rest bundled into 'Other'); pie ignores y2Fields, stacked, axis titles and margins-by-title. |
| `query` | string |  | Own SQL (needs component.dataset; ignored when queryName names an existing page query). Resolves ${...} placeholders but NOT {{...}}; waits for required placeholders (see data.notes). |
| `xField` | string |  | Column for the x axis / pie slice name. Empty -> first column of the first row. Category order = row order of the result (no sorting) -> use ORDER BY. |
| `yFields` | string |  | Comma list of numeric columns (wide format), one series each, e.g. 'order_count,closed_count'. Empty -> auto-detect columns whose first-row value is a JS number (numeric strings are NOT detected). Ignored when seriesField+valueField are set. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `seriesField` | string |  | Long format: column whose distinct values become series. Only active together with valueField. Not in the properties panel (set in JSON). Rows with empty series value are not drawn. |
| `valueField` | string |  | Long format: numeric value column. Only active together with seriesField. Not in the properties panel. |
| `y2Fields` | string |  | Comma list of series keys drawn on a second, right-hand y axis (typical: a rate next to a volume). Keys are column names (wide) or series values (long). These series are removed from the left axis; their colours continue after the left series; legend/tooltip append '(right)'. |
| `y2ChartType` | enum | `line` | Mark type for y2 series. Anything other than 'bar' draws a line. |
| `stacked` | boolean | `false` | Stored as string; exactly 'true' switches stacking on, 'false' always off (whatever stackMode says). Applies to bar and area left-axis series only (lines and y2 series are never stacked). The form of the stack: stackMode. |
| `colors` | string |  | Comma list of CSS colours used by series index (cycled), e.g. '#2f5ba8,#1c7a52'. Empty -> theme palette. A mappingListId colour wins over this. |
| `showLegend` | boolean | `true` | Stored as string; anything but 'false' is on. The legend appears only with 2+ series (or pie slices). |
| `showGrid` | boolean | `true` | Stored as string; anything but 'false' draws horizontal grid lines. |
| `dataLimit` | number | `1000` | Row limit sent with the OWN query (string, parseInt, invalid -> 1000). Not applied to named page queries; a truncated named query shows a notice. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. Also the row used for ${field} in the title (content). |
| `lineInterpolation` | enum | `monotone` | Curve of line/area/y2-line series. 'linear' = straight segments, 'step' = step line (value holds until the next point, stepAfter; for states and limits); anything else is smoothed (monotone). |
| `xAxisLabel` | string |  | Title under the x axis; t:key allowed. Empty = no title. |
| `yAxisLabel` | string |  | Title of the left y axis; t:key allowed. Also used as value label in singlePointMode summary when a series has no own label. |
| `y2AxisLabel` | string |  | Title of the right y axis. Plain text only (t: keys are NOT resolved here). |
| `seriesLabels` | json-object | `{}` | JSON object as STRING mapping a series key (column name or long-format series value) to its display name; values may be t:keys. Invalid JSON is ignored silently. Not in the properties panel. Ignored for series covered by mappingListId. |
| `mappingListId` | string |  | Id of a mapping (reference) list. When set, series keys and pie slice values are treated as codes: label = item displayValue (unknown code keeps its raw value), colour = item backgroundColor, else iconColor, else textColor, else palette slot. Does NOT relabel x-axis ticks of bar/line/area. |
| `xValueType` | enum |  | 'timestamp' formats x ticks and the tooltip header as a localized date-time (day, short month, year, HH:mm) in the viewer language. '' = raw value. |
| `xTimeZone` | string |  | IANA zone (e.g. 'Europe/Paris') for xValueType=timestamp. Applies to zoned ISO strings and epoch numbers (<1e10 = seconds, else ms); naive 'YYYY-MM-DD HH:mm[:ss]' values are shown unchanged (treated as UTC). |
| `singlePointMode` | enum |  | 'summary': when the data has exactly ONE row (not pie), render a compact text block (title, x value, each series 'label: value') instead of a chart. |
| `singlePointMappingListId` | string |  | Mapping list used to render the values in singlePointMode summary (ReferenceValue, compact). |
| `singlePointNotice` | string |  | Note shown under the summary block, and appended to the subtitle when the data has exactly one row; t:key allowed. |
| `sourceNotice` | string |  | Subtitle text (e.g. data source); t:key allowed. |
| `chartHeight` | number |  | Fixed height in px (string). Empty -> fills the container. Clamped to 100..600; non-numeric -> 190. |
| `marginTop` | number |  | Plot margin override in px (string). Empty, negative or unreadable = automatic. |
| `marginRight` | number |  | Plot margin override in px. Empty = automatic (follows the widest direct series label and the y2 axis). |
| `marginBottom` | number |  | Plot margin override in px. Empty = automatic (follows xAxisLabel). |
| `marginLeft` | number |  | Plot margin override in px. Empty = automatic (follows yAxisLabel). |
| `titleIcon` | string |  | Icon name shown before the title (same icon set as the icon selector of tiles/tables). |
| `titleIconColor` | string |  | CSS colour of the title icon; empty -> primary ink colour. |
| `mergeSameX` | boolean | `false` | String flag: 'true' sums yFields/y2Fields of rows with the same xField value into one point - for queries that keep one row per tenant (tenant scope) but should draw one bar per day. |
| `stackMode` | enum |  | Form of the stack while stacking is on: 'normal' (values on top of each other, = stacked 'true'), 'expand' (100 % stack: every x sums to 1, y ticks 0-100 %, tooltip keeps the raw values), 'stream' (area: centred stream graph 'wiggle', bar: 'silhouette'; y ticks hidden because the baseline wanders). Set alone (stacked unset) it also switches stacking on; stacked='false' wins. Bar/area only. |
| `orientation` | enum | `vertical` | 'horizontal' lays bars down (categories on the left axis, values on the bottom axis, radius at the right end, grid vertical). Bar charts with ONE axis only - ignored for line/area/pie and when y2Fields is set. |
| `pieVariant` | enum | `pie` | Pie only: 'donut' draws a ring with the total (format of the value series) and the word Total in the hole. |
| `yScale` | enum | `linear` | Left value axis: 'log' = logarithmic, ticks on powers of ten. Values <= 0 are not drawn (gaps) and counted in a note under the chart. |
| `yMin` | number |  | Lower bound of the left value axis (string number). Empty = automatic (0 included, round steps - the old axis). With a bound the data may overflow the plot (clipped). |
| `yMax` | number |  | Upper bound of the left value axis. Empty = automatic. |
| `y2Min` | number |  | Lower bound of the right axis (y2Fields). Empty = automatic. |
| `y2Max` | number |  | Upper bound of the right axis. Empty = automatic. |
| `xSort` | enum |  | Order of the x categories in the chart: '' = as the query delivers (ORDER BY; default), 'asc'/'desc' by x (numbers numerically, ISO times chronologically, text naturally), 'valueDesc'/'valueAsc' by the sum of the drawn series. Pie: sorts the slices. |
| `xLabelAngle` | number |  | Rotation of the x tick labels in degrees (-90..90, e.g. '-45'); the axis band grows by what the rotated labels need. Empty/0 = horizontal (old). |
| `valueLabels` | enum | `none` | Values at the marks: 'all' = above every bar / point (lying bars: at the end; stacked bars: inside the segment, left out when it does not fit), 'last' = only the last value of each series. Text in ink, in the series format (seriesFormats/yFormat), else compact like the axis. Pie has its own % labels. |
| `zoom` | enum | `none` | Zoom on the x axis: 'drag' = drag across the plot to zoom into that x range, a 'Reset zoom' button appears in the frame header (a hint under the chart says so); 'brush' = a range slider below the plot. Not for pie or lying bars. Zoom only changes the drawing; export and table twin keep all rows. |
| `tooltipSort` | enum | `none` | Rich tooltip: series sorted by value ('desc' largest first, 'asc'). Setting this or tooltipTotal replaces the default tooltip with the rich one (colour mark, name, formatted value; bands as 'low – high'; dashed marks for comparison series and thresholds). |
| `tooltipTotal` | boolean | `false` | String 'true': the rich tooltip shows the total of the left-axis series at that x (bands, thresholds and right-axis series are not counted). |
| `markRightAxis` | boolean | `true` | String 'false': right-axis (y2) series keep their plain name in legend, tooltip and table instead of '<name> (right)'. |
| `yFormat` | string |  | Format of the left axis ticks AND default format of its series (tooltip, value labels, table twin where the table knows the format). Vocabulary (= the chart metric format hints plus widget formats): integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw[:N] \| compact[:N] \| delta[:N] \| currency:CCC[:N] \| duration:ms \| duration:s \| date \| datetime \| time \| month \| profile:<formatProfileId> (shared format profile of the page theme: currency rules, decimals, locale). Unknown text = ignored (old rendering). Axis ticks stay short: currency/decimal ticks compact, unit belongs in the axis title. Empty = old rendering (tooltip 'decimal' 2, axis compact). |
| `y2Format` | string |  | Format of the right axis and its series (same vocabulary as yFormat). |
| `xFormat` | string |  | Format of the x tick labels and the tooltip header (same vocabulary, typically date \| datetime \| month \| time). Wins over xValueType=timestamp. |
| `seriesFormats` | json-object | `{}` | JSON object as STRING: series key -> format (vocabulary of yFormat). Wins over yFormat/y2Format for that series. Keys are column names (wide format); in long format the series keys are group values - use yFormat there. With a chart page query the answer column format (columns[].format) is used when nothing is set, as soon as the data layer passes it on the query handle. |
| `seriesStyles` | json-object | `{}` | JSON object as STRING: series key -> { mark?: 'bar'\|'line'\|'area'\|'step', dash?: true }. mark mixes mark types in one chart (bars + line; needs nothing else, the chart switches to a composed chart), 'step' = step line; dash draws the series dashed (lines/areas) or as an outlined light bar - typical for a comparison series <id>__prev_1w. Also valid for y2 series. |
| `colorScheme` | enum |  | Colour model of the series without a mapping list: '' = by position (series 1 = palette slot 1, old), 'stable' = by VALUE: the same series value (e.g. a tenant) gets the same palette slot in every chart of the page with colorScheme 'stable' (hash slot, collisions on the page move to the next free slot). Uses the custom colors list as palette when set. mappingListId still wins. |
| `bands` | string |  | Band (wash between a low and a high edge, e.g. the usual range of a daily metric). 'auto' = for every drawn series <s> with columns <s>__band_lo and <s>__band_hi (chart page query analysis.band; long format: the band columns of valueField per group). Or a JSON array as STRING: [{ low: column, high: column, series?: series key (colour + axis), label?: text or t:key, color?: css colour }]. Drawn under the series, named in the legend ('<series>: usual range'), both edges as table twin columns; band columns are never auto-detected as series. Empty = no band. |
| `referenceLines` | json-array |  | Thresholds / reference lines, JSON array as STRING: [{ axis?: 'y'\|'y2'\|'x' (default y), value?: number (x: an x value), field?: column (y/y2 only: the threshold follows that column per x, drawn as dashed step line with a legend entry), label?: text or t:key, tone?: 'critical'\|'warning'\|'good'\|'neutral' }]. Static lines carry their label at the line; every tone has its own dash pattern (critical 6-3, warning 3-3, good 8-3-2-3, neutral 4-4), so status is not shown by colour alone. Values are included in the axis range. Lying bars: y lines become vertical. |
| `referenceAreas` | json-array |  | Reference areas, JSON array as STRING: [{ axis?: 'x'\|'y'\|'y2' (default y), from?, to? (numbers on y; x values on x, e.g. a time window), label?, tone? }]. A light wash with a dashed outline in the tone colour, drawn behind the series; the label is drawn above the series. |
| `eventsQuery` | string |  | Name of a second page query with event markers for the x axis (one row per event). Each event snaps to its bucket of the time axis (last x <= event time; exact match for text categories); several events in one bucket = one marker with all labels (most severe tone). A row with an end becomes a time window (area). Events outside the drawn range are counted in a note. Marker = thin dashed line + diamond + first label (+n) at the top, full text as SVG title and in the table twin column 'Event'. Not for lying bars / pie. |
| `eventsTimeField` | string | `time` | Column of eventsQuery with the event time (or x value). |
| `eventsLabelField` | string | `label` | Column of eventsQuery with the label. |
| `eventsEndField` | string |  | Optional column of eventsQuery with an end time: the event becomes a window. |
| `eventsToneField` | string |  | Optional column of eventsQuery with the tone: critical\|error\|danger, warning\|warn, good\|ok\|success, else neutral. |
| `eventColumn` | string |  | Column of the chart's OWN rows: a non-empty value marks that x as an event (label = the value). Can be combined with eventsQuery. |
| `exportMenu` | boolean | `false` | String 'true': a download button in the frame header with Image (PNG: the chart SVG with title and legend, theme colours, 2x), Data (CSV: ';', BOM, the table twin columns, numbers raw, formula-like text defused) and Data (Excel: .xlsx, numbers as numbers, frozen header). The PNG needs the chart view (not the table twin). |
| `pointClick` | enum |  | Click on a bar / line point / pie slice: '' = nothing (default, no pointer, no event); 'drill' = emit the page event appbuilder-chart-point with intent 'drill' (the drill host shows the rows behind the point for a chart page query); 'select' = page selection (announceSelection of the row + groups) + event; 'param' = write the x value into page parameter pointParam + event. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `pointParam` | string |  | Page parameter written by pointClick='param' (name [A-Za-z][A-Za-z0-9_-]{0,39}). |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent: 'drill'\|'select'\|'param'\|'crossfilter', point: { x, groups: { <seriesField>: <series value> } } (= body.point of POST /pages/{id}/chart/drill; wide format groups {}), series: { key, label, axis: 'left'\|'right' } \| null, value, row (plotted row), chartType, bundled? (keys summed in the client-side 'Other' series) }`; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Own query: {{...}} bindings are NOT resolved by chart (unlike radar/heatmap/etc.); use ${...} placeholders or a named page query.
- queryName that is not defined on the page falls back silently to dataset+query; with neither set, view mode shows 'No data source configured'.
- Auto-detected yFields only include columns whose first-row value is a JS number; numeric strings (Postgres NUMERIC) are not found -> list yFields explicitly.
- Long format is only active when BOTH seriesField and valueField are set; then yFields is ignored. Duplicate (x, series) rows are not summed (last wins) -> aggregate in SQL. seriesField/valueField/seriesLabels are not in the properties panel.
- Category/time order is the row order of the result (no sorting) -> ORDER BY in SQL; in long format x order = first appearance.
- At most 8 series get colours; further series are summed into one grey 'Other' series. Pie: at most 6 slices, rest 'Other'.
- y2Fields keys must equal series keys (column names in wide format, series values in long format). If every series is moved to y2 the chart is empty ('No data'): at least one left-axis series is required.
- stacked must be the string 'true'; it has no effect on line charts or y2 series.
- Pie ignores y2Fields and uses only the first y series.
- dataLimit limits only the own query, never a named page query.
- y2AxisLabel is not translated (no t: support), unlike xAxisLabel/yAxisLabel.
- mappingListId relabels series and pie slices, not the x-axis tick labels of bar/line/area charts.
- Every rendering option defaults to the old picture: a page without the key renders exactly as before. Unknown values fall back to that default silently.
- bands='auto' needs the columns <series>__band_lo/__band_hi (chart page query analysis.band). With yFields set only the listed series get a band; with auto-detected series the band columns are not taken as series.
- Reference values and band edges are included in the y range; an explicit yMin/yMax clips them like data.
- orientation='horizontal' is ignored with y2Fields or for line/area/pie; zoom and event markers are off for lying bars.
- stacked='false' always wins over stackMode; stackMode alone (stacked unset) switches stacking on.
- seriesFormats keys are series keys: in long format these are group VALUES - use yFormat there.
- pointClick only announces the click; the rows behind a point come from the drill host and only for a page query of kind 'chart'.

Minimal example:

```json
{
  "id": "chart-1",
  "type": "chart",
  "content": "Orders per status",
  "properties": {
    "chartType": "bar",
    "queryName": "ordersByStatus",
    "xField": "status",
    "yFields": "order_count"
  }
}
```

## Chord (`chord`)

Chord diagram of directed flows between nodes arranged on a circle; arc length = in+out volume, ribbons = edge values (e.g. transfers between account countries). Use chord when flows go both ways between peers; sankey for staged left-to-right flows, graph for relationship networks.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

One row per edge; same (source, target) pairs are summed; edges with total <= 0 dropped. First 8 nodes (by appearance) get colours, further nodes grey. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Chord` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Chord'. createNew sets 'Chord'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `sourceField` (required) | string |  | Source column. Empty -> 'source'. |
| `targetField` (required) | string |  | Target column. Empty -> 'target'. |
| `valueField` (required) | string |  | Numeric value column. Empty -> 'amount'. Rows with non-numeric values are skipped. |
| `dataLimit` | number | `20000` | Stored as string (e.g. '20000'), parsed with parseInt; unparsable -> 20000. Also applied to named-query rows: only the first N rows are evaluated, with a notice. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. sourceField -> 'source', targetField -> 'target', valueField -> 'amount'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Null source/target become a node named '-'.
- Only 8 nodes are coloured; aggregate small nodes into 'Other' in SQL for readability.

Minimal example:

```json
{
  "id": "chord-1",
  "type": "chord",
  "content": "Transfers between countries",
  "properties": {
    "queryName": "countryTransfers",
    "sourceField": "from_country",
    "targetField": "to_country",
    "valueField": "amount"
  }
}
```

## Code viewer (`codeviewer`)

Read-only monospace text block with line numbers (configuration snippets, SQL, YAML, raw messages) taken from a record column or a fixed template. No syntax highlighting. Use jsonviewer for browsable JSON, keyvalue for field lists.

Record: 1) properties.queryName -> first row of the named page query; 2) component.dataset + properties.query -> own first row (limit 1), placeholders resolved SQL-safe against window[listenTo], reloading on row-selected (if SQL changed)/filters/data changes; 3) otherwise the selected row (row-selected detail.data / window[listenTo]). Text: properties.field wins; else properties.code (or component.content) as template resolved against the record.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | NOT a title: used as the code template when properties.code is empty. Keep '' unless you want that. |
| `field` | string |  | Column of the record to show; takes precedence over code. Null/missing -> empty text. |
| `code` | string |  | Fixed text template (when field is empty); resolves ${column}, ${param.x}, ${filter.x}, ${input.x}, ${user.*}, {{...}} against the record. |
| `language` | string |  | Display label only (e.g. 'yaml', 'sql'), shown upper-case in the header; no highlighting. |
| `showLineNumbers` | boolean | `true` | String flag; anything but 'false' shows a line-number gutter. |
| `wrap` | boolean | `false` | String flag; only 'true' wraps long lines (otherwise horizontal scroll). |
| `fontSize` | string | `12px` | CSS font size of code and line numbers; empty -> '12px'. |
| `maxLines` | number | `2000` | Max lines rendered (string; invalid/<=0 -> 2000); 'Display limited' note when cut. |
| `title` | string |  | Header text above the code; 't:key' translated. The header bar shows when title or language is set. |
| `emptyText` | string |  | Shown when there is no text; 't:key' allowed. Fallback 'No content'. |
| `queryName` | string |  | Named page query whose first row is the record. |
| `dataset` | string |  | Dataset id for the own query fallback. |
| `query` | string |  | Own SQL fallback (first row). |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row. |

**Events:** emits none; listens to `row-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- component.content is the code fallback, not the header - put the header in properties.title.
- In edit mode an empty result shows a sample YAML snippet, so the editor preview is not proof that the field exists.

Minimal example:

```json
{
  "id": "codeviewer-1",
  "type": "codeviewer",
  "content": "",
  "properties": {
    "title": "Raw message",
    "field": "raw_message"
  }
}
```

## Comments (`comment`)

Note thread for one business object (order, event): lists notes saved in Capisco (/api/notes) plus an optional read-only external history from SQL, and lets the user add (and delete) notes. Use document for file attachments of the same object (same key pair), timeline for system-generated event history.

Notes are keyed by the pair (entityKey, entityValue): GET /api/notes?key=&value=, POST /api/notes {key, value, text}, DELETE /api/notes/<id>. Optional external history: properties.dataset + properties.query (limit 200), columns read by fixed names: text\|commenttext, autor\|author\|loginname, timestamp\|createdon\|created_at. Nothing loads in the editor.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Comments` | Title above the thread. 't:key' and ${column}/${param.x} (title rules: empty additions are dropped) allowed. Empty = no title. |
| `entityKey` | string | `record_id` | Name of the object type the notes belong to, e.g. 'order_id' or 'record_id' (must equal the external system's key if histories should match). Empty = nothing loads, no input. |
| `entityValue` | string | `${param.record_id}` | Value identifying the object; template resolved with ${param.x} (URL), ${column} of the selected row (listenTo), ${filter.x}, ${input.x}. If any required placeholder is unresolved the widget shows 'Please select a row' and hides the input. |
| `deletable` | boolean | `true` | String; anything but 'false' shows a delete button on notes from /api/notes (legacy rows are never deletable). |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row for ${column} in entityValue/query (re-read on row-selected and every 1 s). Empty = 'capiscoSelectedRow'. |
| `dataset` | string |  | Dataset id for the external history query. NOTE: lives in properties.dataset (NOT component-level dataset). |
| `sourceField` | string | `source` | Column of the history query that names where an entry comes from (e.g. Workflow, Import); shown as the chip of an imported entry. Rows without it use sourceLabel. |
| `sourceLabel` | string |  | Chip text of imported entries without a source column value (t: allowed). Default: External system. The history reloads when a form or workflow on the page reports changed data. |
| `query` | string |  | Optional SQL for read-only legacy comments, with ${param.x}/${column} placeholders (SQL-escaped); not run while placeholders are unresolved. Alias columns to text, author, timestamp (or commenttext, loginname, createdon). |

**Events:** emits none; listens to `row-selected (re-reads listenTo; also polls every 1 s)`.

**Pitfalls:**

- createNew uses entityKey 'record_id' and entityValue '${param.record_id}' - change both for detail pages, otherwise notes attach to a non-existing record id and the widget waits for ?record_id=.
- The legacy dataset is properties.dataset; a component-level 'dataset' is ignored by this widget.
- Notes are plain text from a single-line input (Enter saves); no rich text, no editing of saved notes.
- Entries are sorted by the LOCALE-FORMATTED timestamp string, so order across days/months can be wrong.
- Any note from /api/notes gets a delete button when deletable is on - the client does not check authorship (the server may).

Minimal example:

```json
{
  "id": "order-notes",
  "type": "comment",
  "content": "Notes",
  "properties": {
    "entityKey": "order_id",
    "entityValue": "${param.order_id}"
  }
}
```

## Confusion matrix (`confusion`)

2x2 confusion matrix (TP/FN/FP/TN) of a binary score at a threshold with precision, recall, specificity, F1 and accuracy; optional slider to move the threshold, which is published as an input value. Use roc for performance over all thresholds.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``, ``.

Pre-computed mode is active only when ALL four tp/fp/fn/tnField are set (first result row is read; threshold then lives in the SQL). Otherwise raw rows are counted in the browser. Paths: 1) queryName 2) dataset+query (resolveAllSql: {{...}} and ${...} incl. ${input.<stateName>}); own query reloads on row-selected/appbuilder-filters-changed/appbuilder-data-changed but NOT on appbuilder-input-changed. Edit mode without rows shows sample data. Table twin lists counts, shares and metrics. Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Confusion matrix` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Confusion matrix'. createNew sets 'Confusion matrix'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `labelField` | string |  | Raw mode label column. |
| `scoreField` | string |  | Raw mode score column. |
| `positiveValue` | string | `1` | Positive label (createNew '1'); compared case-insensitively as text, numerically ('1.0' = '1'), and booleans match '1'/'true'. |
| `threshold` | number | `0.5` | Starting threshold (string, createNew '0.5'); predicted positive when score >= threshold. Invalid -> 0.5. |
| `allowThresholdChange` | boolean | `false` | String 'true' (or boolean true) shows a slider in the widget (raw mode only). createNew 'false'. |
| `dataLimit` | number | `20000` | Row limit of the own query (string, createNew '20000'); raw-mode notice when reached. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `thresholdMin` | number | `0` | Slider minimum (string). |
| `thresholdMax` | number | `1` | Slider maximum (string). |
| `thresholdStep` | number | `(max-min)/100` | Slider step (string); empty/<=0 -> span/100 (0.01 when span <= 0). |
| `stateName` | string |  | Name under which slider changes are published (window.appBuilderInputs/appBuilderActionInputs[stateName] and the event detail.name) so other queries can use ${input.<stateName>}. Empty -> published under the component id only. |
| `tpField` | string |  | Pre-computed TP column (all four needed). |
| `fpField` | string |  | Pre-computed FP column. |
| `fnField` | string |  | Pre-computed FN column. |
| `tnField` | string |  | Pre-computed TN column. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits `appbuilder-input-changed (on slider change; detail = {componentId, name: stateName \|\| componentId, value: threshold number})`; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Pre-computed mode needs all four tp/fp/fn/tnField; with fewer set the widget silently stays in raw mode.
- The slider exists only in raw mode and only when allowThresholdChange is 'true'.
- The confusion widget's own query does not reload on its own slider change; other widgets/page queries that use ${input.<stateName>} must react to appbuilder-input-changed (named page queries do).
- Score scale must match the threshold scale (0..1 vs 0..100): adjust threshold/thresholdMax accordingly.

Minimal example:

```json
{
  "id": "confusion-1",
  "type": "confusion",
  "content": "Matrix at 0.5",
  "properties": {
    "queryName": "labelledScores",
    "labelField": "is_churned",
    "scoreField": "score",
    "threshold": "0.5"
  }
}
```

## Content View Table (`contentviewtable`)

Label/value detail card for ONE record (a selected order, a shipment): each configured row shows a label and one or more formatted fields (mapping lists, currency, dates, badges, flags, progress bars, links, copy buttons), optionally in several column pairs with group headers. Use it for order detail tiles; use keyvalue for a quick unconfigured dump of all fields of a row, aggrid (or table) for many rows, list for a compact list of items.

**Data:** a page query (property `queryName`), one row. Columns: ``, ``, ``.

Record source in priority order: 1) properties.queryName = named page query; the FIRST row is shown, the page layer runs/re-runs it (on selection, filter, URL param changes); listenTo and row-selected are then ignored. 2) properties.dataset (dataset id, inside properties, NOT top-level) + properties.detailQuery: SQL whose ${field} placeholders are filled from the selected row (window[listenTo] polled every second, or document 'row-selected' event detail.data); also ${param.x}, ${input.x}, ${filter.x}, ${user.username}, ${user.language}. Sent to /api/datasets/<id>/query with limit 1; first row shown; skipped while a placeholder is unresolved; runs without a selection when all placeholders resolve (e.g. only ${param.orderId}). 3) Neither set: the selected row object itself (window[listenTo] / row-selected) is displayed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Content View Table` | Editor label only; not rendered. The visible title is style.tableTitle. |
| `rows` (required) | json-array | `[{"id":"row-0","label":"Key","variables":[{"id":"var-0","name":"id_key","valueType":"text"}],"formatting":{}}]` | JSON string: ordered list of displayed rows (label + value cell). Unparseable -> no rows. Legacy rows of shape {label, value:'$var.field', valueType} are converted to one variable automatically. |
| `style` | json-object | `{"headerBackgroundColor":"#f9fafb","headerTextColor":"#4a5058","rowBackgroundColor":"#ffffff","rowAlternateBackgroundColor":"#f3f4f6","borderColor":"#e8e9ec","width":"100%","maxHeight":"400px","fontSize":"14px","labelFontSize":"14px","valueFontSize":"14px"}` | JSON string: table look. Missing keys fall back to defaults; unparseable -> all defaults. With styleProfile 'theme' the page's shared detail-table style sits between defaults and this local JSON (local wins). |
| `listenTo` | string | `capiscoSelectedRow` | Name of the window variable holding the selected row (polled every 1 s). Ignored when queryName is set. In addition, any document 'row-selected' event with detail.data updates the tile regardless of this name. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name); its first row is the record. Takes precedence over dataset/detailQuery and listenTo. Unknown name -> 'The configured page query is unavailable.' |
| `requiredQuery` | string |  | Name of another page query that must have loaded a row before this tile shows data (only used together with queryName); while it loads/errs/is empty the tile shows loading/error/'No data available'. No panel field. |
| `dataset` | string |  | Dataset id (string) for detailQuery. Lives in properties (not the top-level component.dataset). |
| `detailQuery` | string |  | SQL for path 2; placeholders ${field} (selected row), ${param.x}, ${input.x}, ${filter.x}, ${user.username}, ${user.language} are substituted SQL-safely; only the first result row is used; the same resolved SQL is not re-sent. |
| `styleProfile` | enum |  | 'theme' applies the page's shared detail-table style (presentation.detailTableStyle) under the local style JSON. |
| `refreshable` | boolean | `false` | Real boolean (panel writes true/false; any truthy value incl. the string 'false' turns it on). Shows a refresh icon in the title bar that re-sends the detailQuery. |
| `exportable` | boolean | `false` | Real boolean, truthy check. Shows a CSV download icon: two columns (header labels, value text); file name from the title. |
| `exportSeparator` | string | `;` | CSV separator for exportable. |
| `exportCharset` | enum | `UTF-8` | CSV encoding; UTF-8-BOM for Excel; single-byte sets replace unknown characters with '?'. |

**Events:** emits none; listens to `row-selected (document event; detail.data = row) - only when queryName is empty`, `window[listenTo] polled every second (default capiscoSelectedRow)`, `named page query state (queryName / requiredQuery)`.

**Pitfalls:**

- rows and style are JSON STRINGS; every row needs id, label, variables (array) and formatting (object, may be {}) - a missing formatting is fine for rendering but variables must be an array or the row crashes.
- A row with 2+ variables or ANY concatenation object is rendered as joined text: valueType renderers (badge, flag, link, progress, image, email) and mapping-list icons/colours are skipped there.
- External link urlTemplate and link-type values use $var.<field> placeholders; the panel hint '{field}' is wrong - {field} stays literal.
- With queryName set, the refresh button does nothing (it only re-runs detailQuery); the page query refreshes centrally.
- dataset for detailQuery is properties.dataset, not the top-level component.dataset used by other widgets.
- Labels resolve t: keys but not ${field}; tableTitle and tooltip resolve both.
- Header row shows literal English 'Field'/'Value' unless headerFormatMode is 'hide' or showHeader is false; with 'custom' the titles are shown verbatim (no t: resolution on screen).
- refreshable/exportable are tested for truthiness: the string 'false' enables them - use real booleans or omit.
- Without queryName/detailQuery, any 'row-selected' event on the page (from any grid) replaces the record.
- Currency formatting needs an alphabetic ISO code (EUR) in currencyField/currencyCode; numeric codes (978) leave the amount unformatted.
- style.maxHeight is not applied.

Minimal example:

```json
{
  "id": "contentviewtable-1",
  "type": "contentviewtable",
  "content": "Order details",
  "properties": {
    "queryName": "orderDetail",
    "rows": "[{\"id\":\"row-order\",\"label\":\"Order ID\",\"copyable\":true,\"variables\":[{\"id\":\"v-order\",\"name\":\"order_id\",\"valueType\":\"text\"}],\"formatting\":{}},{\"id\":\"row-status\",\"label\":\"Status\",\"variables\":[{\"id\":\"v-status\",\"name\":\"status\",\"valueType\":\"text\",\"mappingListId\":\"12\"}],\"formatting\":{}},{\"id\":\"row-amount\",\"label\":\"Amount\",\"variables\":[{\"id\":\"v-amount\",\"name\":\"amount\",\"valueType\":\"number\",\"formatting\":{\"number\":{\"numberPrecision\":\"currency\",\"currencyField\":\"currency\"}}}],\"formatting\":{\"bold\":true}}]",
    "style": "{\"tableTitle\":\"Order\",\"showTitle\":true}",
    "listenTo": "capiscoSelectedRow"
  }
}
```

## Conversation (`conversation`)

The conversation of ONE record (ticket, case, request) as the centre of a record page: received and sent messages as cards, internal notes tinted, events as one-liners, with day separators, filter chips, order switch and jump to latest. Reply, Reply all, Forward, Add note and New message open an inline composer whose Send STARTS A WORKFLOW. Use comment for simple note threads stored in Capisco, timeline for read-only event history.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``.

Only a named page query (no own SQL). Each row is one entry; column names are set per field and default to id, created_at, kind, author, author_address, recipients, subject, body, visibility, attachments, parent_id. The editor shows sample entries while the query has no rows.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Conversation` | Widget title; 't:key' allowed. Empty = no title. |
| `queryName` (required) | string |  | Named page query, one row per entry. THE SECURITY BOUNDARY: it must itself leave out internal rows for users who may not read them (e.g. with ${user.roles}); the browser filter (hideInternalForRoles) only hides them on screen. |
| `idField` | string | `id` | Column with the entry id (used for replies, parent links and ${entry.id}). |
| `timeField` | string | `created_at` | Column with the entry time: ISO text, 'YYYY-MM-DD HH:mm:ss', epoch seconds or milliseconds. |
| `kindField` | string | `kind` | Column with the kind: in/inbound/received, out/outbound/sent, note/internal, event/system (more words via kindMap). Unknown values count as received messages. |
| `authorField` | string | `author` | Column with the author's display name (avatar initials come from it). |
| `addressField` | string | `author_address` | Column with the author's address or role, shown next to the name and prefilled as recipient of a Reply to a received message. |
| `recipientsField` | string | `recipients` | Column with the recipients: a JSON array, or text separated by commas or semicolons. Shown collapsed after two. |
| `subjectField` | string | `subject` | Column with the optional subject; events show it as their text. |
| `bodyField` | string | `body` | Column with the body text, shown as plain text or as cleaned Markdown (bodyFormat). |
| `visibilityField` | string | `visibility` | Column with public/internal (also private, true, 1, yes = internal). Notes are always internal. |
| `attachmentsField` | string | `attachments` | Column with a JSON list of {name, url} (or plain url strings). Links only; unsafe schemes are dropped. |
| `parentField` | string | `parent_id` | Column with the id of the entry this one answers; shows an 'In reply to' link that jumps to it. |
| `bodyFormat` | enum | `text` | 'text' = plain text (never HTML), 'markdown' = a small Markdown subset rendered through the shared sanitiser; HTML in the source is always escaped. |
| `sortOrder` | enum | `asc` | Initial order; the viewer can switch it in the toolbar. |
| `entryActions` | string | `reply,replyAll,forward,note` | Comma list of the actions under each message: reply, replyAll, forward, note. Notes only offer 'note'; events none. |
| `newMessage` | boolean | `true` | Real boolean: show the New message button at the top. |
| `workflowId` | string |  | Id of the workflow Send starts (the only thing Send does). Required for sending. |
| `workflowInput` | json-object | `{   "recordId": "${param.record_id}",   "action": "${composer.action}",   "entryId": "${entry.id}",   "visibility": "${composer.visibility}",   "text": "${composer.text}",   "recipients": "${composer.recipients}",   "subject": "${composer.subject}" }` | JSON object sent as the workflow input. Parsed first, then each value filled: ${composer.text\|visibility\|recipients\|subject\|action}, ${entry.id\|kind\|author\|address\|subject\|parentId\|time} or ${entry.<query column>}, ${param.x}, ${filter.x}, ${input.x}, ${user.x}. A value that is only one placeholder keeps its type (recipients stay a list). |
| `refreshQueries` | boolean | `true` | Real boolean: after a successful run rerun all page queries (else only the widget's own query); grids and widgets also get appbuilder-data-changed. |
| `hideInternalForRoles` | string |  | Comma list of roles (ROLE_ prefix ignored) that do not see internal entries, the notes filter or the Add note action, and can only send public messages. Display only - filter the page query too. |
| `workflowName` | string |  | Legacy alternative to workflowId: the workflow's name. |
| `kindMap` | json-object |  | Own kind words, e.g. {"customer":"in","agent":"out"}; targets are in, out, note, event (or their known synonyms). |
| `collapseLines` | number | `12` | Bodies with more lines (or more than 100 characters per line in total) start folded with 'Show more'. |
| `density` | enum | `standard` | compact = tighter cards. |
| `emptyText` | string |  | Text without entries; 't:' allowed. Default: 'No entries yet'. |
| `maxLength` | number | `20000` | Longest message the composer accepts (characters). |

**Events:** emits `appbuilder-data-changed (after a successful send)`; listens to `named query updates`.

**Pitfalls:**

- Hiding internal entries by role is display only; a page query that returns internal rows to such a user still sends them to the browser.
- Send does nothing but start the workflow: storing the entry, mailing recipients and checking rights belong into the workflow.
- Without workflowId (or workflowName) Send shows 'No workflow selected'.
- workflowInput must be a JSON object; an invalid one is reported at the composer and nothing runs.
- Notes and the internal choice are hidden for roles in hideInternalForRoles.

Minimal example:

```json
{
  "id": "request-conversation",
  "type": "conversation",
  "content": "Conversation",
  "properties": {
    "queryName": "requestEntries",
    "workflowId": "12"
  }
}
```

## Country context (`countrycontext`)

Highlights the countries related to ONE record (e.g. origin, delivery, billing, headquarters) on a small world map with a legend; clicking a role focuses its country. Use geomap for many points with coordinates, countryhistory for the countries of an entity over time.

**Data:** a page query (property `queryName`), one row. Columns: ``.

Row source as recordsummary. Unknown/0/N/A codes are listed as 'Not provided or unrecognized'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Country-level context` | Panel title shown in the header (default 'Country-level context'). 't:<key>' is translated. Empty = no header. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). When set, the widget shows that query's FIRST row and ignores the selection. Empty = show the page's selected row (see listenTo). Preferred for detail pages driven by ${param.x}. |
| `listenTo` | string | `capiscoSelectedRow` | Only used when queryName is empty: the window variable holding the selected row. 'capiscoSelectedRow' = the row last selected in any aggrid/table/list on the page. Another name is looked up in window.appBuilderRecordSelections first, then window[name]. |
| `referenceListId` | string |  | Optional mapping list id used to resolve country codes (source values -> country). Empty = built-in ISO aliases. |
| `roles` (required) | json-array | `[{"label":"Origin country","field":"country"},{"label":"Partner country","field":"partner_country"}]` | JSON string: which columns hold a country and how each role is labelled/coloured on the world map. |
| `requiredQuery` | string |  | Optional named page query that must have returned a row before this widget shows anything (gate for dependent panels). |
| `requireUnique` | boolean | `false` | With queryName: show an 'ambiguous record' error when the query returns more than one row (or was truncated) instead of silently using the first. Real boolean (=== true). |
| `emptyText` | string |  | Text when there is no row. 't:' allowed. Default: 'Please select a row' (selection mode) or 'No data for the selected filters' (queryName mode). |
| `editorPreview` | enum |  | Editor only (never in the viewer): '' = bound record, 'sample' = synthetic values per configured field, 'long' = long texts, 'missing' = all null. For checking layout. |
| `displayMode` | enum | `map` | map = world map plus role list; list = role list only. |
| `showLabels` | boolean | `false` | Real boolean: print ISO codes on the map and in the list. |
| `mapHeight` | number | `280` | Map height in px (160-800). |
| `density` | enum | `standard` | compact panel. |
| `sourceNotice` | string |  | Provenance line ('t:' allowed). |
| `fields` | json-array |  | Optional JSON string (recordsummary.fields structure): extra facts shown as label/value rows under the map. |
| `summaryTitle` | string |  | Title of the optional fields block. |

**Events:** emits none; listens to `row-selected`, `appbuilder-record-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed (selection mode; also polls the variable every 250 ms)`, `named query updates (queryName mode)`.

**Pitfalls:**

- Country values are matched as codes; free-text country names are not recognised.
- roles is required; empty roles render an empty map.

Minimal example:

```json
{
  "id": "geo",
  "type": "countrycontext",
  "content": "Countries",
  "properties": {
    "queryName": "orderDetail",
    "roles": "[{\"label\":\"Origin country\",\"field\":\"origin_country\"},{\"label\":\"Delivery country\",\"field\":\"delivery_country\"}]"
  }
}
```

## Country history (`countryhistory`)

Shows the countries of one entity over time (e.g. the countries a product was shipped to this year) on a map plus a table with count and first/last seen. Use countrycontext for the countries of ONE record, geomap for coordinates.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Only a named page query is supported (no dataset/selection path).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `t:countryHistory.title` | Title; 't:' allowed. |
| `queryName` (required) | string |  | Named page query with one row per observation. |
| `countryField` (required) | string | `country` | Column with the country code. |
| `timeField` (required) | string | `observed_at` | Column with the observation time. |
| `observationIdField` (required) | string | `observation_id` | Column with a unique observation id; duplicates are counted once, conflicting duplicates raise an error. |
| `roleField` | string | `role` | Optional column listed as role(s) per country. |
| `timeZone` | string | `UTC` | IANA zone used to interpret local timestamps and to display dates. |
| `mapHeight` | number | `310` | Map height in px (200-800). |
| `referenceListId` | string |  | Optional mapping list for country codes. |

**Events:** emits none; listens to `named query updates`.

**Pitfalls:**

- Rows without id or valid time are counted as invalid and reported, not shown.
- A truncated query (row limit) is announced; raise the query limit if counts matter.

Minimal example:

```json
{
  "id": "delivery-countries",
  "type": "countryhistory",
  "content": "Delivery countries",
  "properties": {
    "queryName": "deliveryHistory",
    "countryField": "country",
    "timeField": "observed_at",
    "observationIdField": "observation_id"
  }
}
```

## Distribution (histogram) (`histogram`)

Distribution of ONE numeric column, binned in the browser from raw rows, with mean/median markers, optional groups (stacked or overlaid, max 4) and log count axis. Use histogram for the shape of a distribution; boxplot to compare spreads across many groups, chart for values that are already aggregated.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Send raw rows (one value per row), not pre-aggregated counts. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Distribution` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Distribution'. createNew sets 'Distribution'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `valueField` (required) | string |  | Numeric column. Empty -> 'amount' (sample column). |
| `bins` | number | `20` | Bin count (string, createNew '20'), clamped 1..200. |
| `groupField` | string |  | Optional group column (the maxGroups most frequent groups, default 4, alphabetical colours, rest 'Other'). |
| `groupMode` | enum | `stacked` | How groups are drawn (createNew 'stacked'). |
| `dataLimit` | number | `20000` | Stored as string (e.g. '20000'), parsed with parseInt; unparsable -> 20000. A notice appears when the row count reaches it (also for named queries). |
| `logScale` | boolean | `false` | String 'true' = logarithmic count axis (createNew 'false'). |
| `showMarkers` | boolean | `true` | Anything but 'false' draws mean and median lines (createNew 'true'). |
| `maxGroups` | number | `4` | String 1-8: how many groups (by frequency) are drawn separately before the rest is bundled into 'Other'. Default 4; capped at the eight categorical colours. |
| `colorMap` | json-object |  | Optional JSON object: groupField value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour. Values without an entry keep their palette slot; the bundled 'Other' stays grey. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `binWidth` | number |  | Fixed bin width (string, comma decimal allowed); takes precedence over bins; capped at 200 bins with a notice. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. valueField -> 'amount'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Pre-aggregated rows (bucket, count) are binned as values, not as counts - use chart for those.
- Only maxGroups groups (default 4, at most 8) get colours; more are merged into 'Other'.

Minimal example:

```json
{
  "id": "histogram-1",
  "type": "histogram",
  "content": "Amount distribution",
  "properties": {
    "queryName": "orderList",
    "valueField": "amount"
  }
}
```

## Event timeline (`eventtimeline`)

Horizontal event timeline of one record (e.g. the shipments of a customer around an order) on a local time axis (days/hours of a time zone, default: the browser's zone), in four drawings (timelineStyle): 'lanes' (recommended, createNew default) = one swim lane per category or laneField value, every event a small status shape (disc with ! = critical/failed, triangle = warning/delayed, tick = good/completed, diamond = other) sized by amount, value pills only for the biggest values per lane, the hovered and the selected event, a density strip (volume, critical share in its colour) above the axis; 'track' = one track with a line icon per event (iconField/iconMap), compact value pills alternating above/below without overlap, dense stretches as count chips (ring in the worst status), minimap to choose the range; 'card' = event cards (icon, time, amount, country pill, second line, status mark) above/below the axis on hairlines, for the few events of an order; 'classic' (no key) = pins with a stem and boxed label below the axis, labels stacked in rows, clusters ('12 events') where rows run out. In every style: colour by field (inline map, mapping list, else house status colours by the category's words, else palette), a legend with counts that hides/shows categories, vertical markers (e.g. a due time, now) with a label chip, a selection that dims the rest (focus; click on the empty plot ends it), zoom with pinch, Ctrl/Cmd+wheel or the buttons, pan by dragging or horizontal wheel, own date range (from / to / days) that can write page parameters for the query, full screen, tooltip with a field list, a click selects the row, sets a page parameter or opens a page; bundles open (zoom in) on click, so 1000+ events stay readable. Use statetimeline for several tracks/status durations, timeline for a vertical event list.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

One event per row; rows with unreadable time are skipped (counted in a note). Data paths: 1) queryName = named page query; 2) component.dataset + properties.query (own SQL with ${field}/${param.x} placeholders, POST /api/datasets/{id}/query with limit dataLimit, default 5000). The own query reloads on row-selected, page-param-changed, appbuilder-filters-changed and appbuilder-data-changed. With fromParam/toParam the date range control writes those page parameters as YYYY-MM-DD (local dates of timeZone, 'to' inclusive) - use them in the page query as ${param.<name>}; dragging/zooming only changes the view, it does not re-query. Without page parameters the start range is defaultDays days ending with the day of the newest event, or all events (empty defaultDays). In the builder (edit mode) without rows it draws sample data. Plain vertical wheel scrolling is left to the page.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Timeline` | Title (t:key allowed). Empty -> 'Timeline'. |
| `timelineStyle` | enum | `lanes` | Drawing: lanes (recommended; createNew writes it), track, card or classic. Missing/unknown = classic. Data, range, zoom, legend, markers, tooltip and click are the same in every style. |
| `queryName` | string |  | Named page query with the events (recommended). |
| `timeField` | string | `event_time` | Event time column (default 'event_time'). |
| `labelField` | string | `amount` | Column shown on the pin label (e.g. amount). Empty -> dots only. |
| `labelFormat` | enum | `currency` | Format of the label value; currency uses currencyField (per row) or currency (fixed ISO code). |
| `currencyField` | string | `currency` | labelFormat currency: column with the ISO currency code per row. |
| `colorField` | string | `status` | Category column for pin colour and legend (e.g. status). |
| `colors` | json-object |  | JSON string {value: colour}; colour = good \| warning \| serious \| critical (theme status colours) or a CSS colour. Wins over colorListId. |
| `markers` | json-array |  | JSON string of vertical lines (max 20). source 'field' = field of the first row of page query 'query' (or of the first event row that has it), 'param' = page parameter, 'value' = fixed ISO time, 'now'. label (t:key allowed) shows in the legend row, colour token or CSS colour (default critical). |
| `timeZone` | string |  | IANA time zone of the axis, the date inputs and the page parameters (default: the browser's zone; unknown -> UTC). |
| `maxLabelRows` | string | `6` | Label rows before close events are bundled (1..20, default 6; full screen uses the screen height). |
| `zoom` | boolean | `true` | 'true' (default) \| 'false': zoom/pan gestures and buttons. |
| `showRangeControl` | boolean | `true` | 'false' hides the range control. Default: ONE range-picker button in the header (caption 'Last 7 days' or the dates) with presets 24 h / 7 / 30 / 90 days counted back from the end of the last event's day, and a custom from/until pair; it writes fromParam/toParam when set. |
| `clickAction` | enum | `select` | Click on a pin: 'select' (default) makes the row the page selection (row-selected, {{components.<id>.selectedRow.x}}); 'param' sets page parameter selectionParam to row[selectionField \|\| idField]; 'link' opens page link 'link'; 'none'. A click on a cluster always zooms into it. |
| `query` | string |  | Own SQL when no page query is used (needs component.dataset). |
| `dataLimit` | string |  | Row limit of the own SQL (default 5000). |
| `listenTo` | string |  | Window selection variable for ${field} placeholders of the own SQL (default capiscoSelectedRow). |
| `currency` | string |  | labelFormat currency: fixed ISO code when there is no currencyField. |
| `decimals` | string |  | Decimals for currency/number/compact (empty = automatic). |
| `idField` | string |  | Stable id column (selection identity; also the default value for clickAction 'param'). |
| `colorListId` | string |  | Mapping list id: sourceValue -> displayValue (legend text) and backgroundColor/iconColor/textColor (pin colour). Values without entry take the palette. |
| `laneField` | string |  | lanes: column whose values form the lanes (empty = colorField). Shapes still follow colorField. |
| `laneOrder` | string |  | lanes: comma-separated lane values in this order (case-insensitive); the rest follows by status level (calm first, critical nearest the axis), the empty value last. More than 12 values: the rarest share an 'Other' lane. |
| `sizeField` | string |  | lanes: numeric column for the marker size (area grows with the value, scale capped at the 98th percentile) and the top-N pills; empty = labelField. |
| `topLabels` | string |  | lanes: value pills per lane for the biggest values (default 3, 0 = only hover/selection). |
| `iconField` | string |  | track/card: column with an icon key per row (built-in line icons e.g. person, device, location, phone, email ...; uploads from the icon library) or a value mapped by iconMap. |
| `iconMap` | json-object |  | track/card: JSON string {value: iconKey} for iconField values (e.g. channel codes). |
| `defaultIcon` | string |  | track/card: icon key when a row has none (default 'card'). |
| `subtitleField` | string |  | card (and tooltip of the styled views): second line of a card, e.g. the customer name. |
| `countryField` | string |  | card (and tooltip): country code column (alpha-2/alpha-3/numeric) shown as a round flag with the country name. |
| `minimap` | boolean |  | track/card: overview strip below the chart (all events, critical ones in their colour; drag the window to pan, its edges to change the range). String 'true'/'false'; default true for track, false for card. |
| `tooltipFields` | json-array |  | JSON string [{field, label?, format?}] shown in the tooltip below time, label and category. |
| `locale` | string |  | Optional locale for dates/numbers (default: the UI language's locale; English shows en-GB day-month order). |
| `defaultDays` | string |  | Days shown at start, ending with the day of the newest event (empty = fit all events). |
| `fromParam` | string |  | Page parameter written with the range start (YYYY-MM-DD) when the user changes from/to/days; also read as the initial range. |
| `toParam` | string |  | Page parameter written with the range end (YYYY-MM-DD, inclusive). |
| `selectionParam` | string |  | clickAction 'param': page parameter name. |
| `selectionField` | string |  | clickAction 'param': column whose value is written. |
| `link` | json-object |  | clickAction 'link': page link {pageId, params:{param: field}, openIn?:'window'} like other widgets. |
| `emptyText` | string |  | Text without events (t: allowed). |
| `toneChips` | string | `counts` | Category chips of the legend: counts (default, with the number of events) \| plain (without counts) \| off (no chips; marker keys and the time zone stay). |
| `titleIcon` | string |  | Optional icon name before the title. |
| `titleIconColor` | string |  | Colour of the title icon. |

**Events:** emits `row-selected (clickAction select)`, `page-param-changed (range control with fromParam/toParam, clickAction param)`; listens to `row-selected`, `page-param-changed`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- fromParam/toParam only help when the page query uses ${param.<name>}; without them the range control only changes the view.
- Times without a zone are read by the browser as local time; deliver ISO timestamps with offset or UTC 'Z'.
- Ctrl/Cmd+wheel zooms; a plain vertical wheel scrolls the page (so the widget can sit in a continuous sections page).
- Not the vertical list 'timeline' and not 'statetimeline' (several tracks).
- timelineStyle missing = classic (old pages unchanged); set 'lanes' for many events, 'card' for the few events of one order, 'track' when icons per category matter.
- The status shape comes from the category's words (positive words such as completed/ok = tick, warning words such as delayed/pending/warning = triangle, critical words such as failed/error = disc with !) or its colour hue; give colors for categories with other names.

Minimal example:

```json
{
  "id": "shipment-timeline",
  "type": "eventtimeline",
  "content": "Timeline",
  "column": 0,
  "columnSpan": 12,
  "properties": {
    "timelineStyle": "lanes",
    "queryName": "customerShipments",
    "timeField": "shipped_at",
    "labelField": "amount",
    "labelFormat": "currency",
    "currencyField": "currency",
    "colorField": "status"
  }
}
```

## External page (`iframe`)

Embeds or opens an external application page whose URL is built from the selected record (e.g. the record in an external system, a map, a supplier site). Modes: inline iframe, button only (new tab/window) or both. Use image for a single picture, html for own markup.

URL placeholders: ${column} of the selected row (listenTo, re-read on row-selected and every 1 s), ${param.x}, ${filter.x}, ${input.x}, {{...}}. The frame/button stays inactive ('Waiting for values for: ...') until every ${} placeholder has a non-empty value.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Title in the header row; 't:key' allowed. Also the iframe title. |
| `url` | string |  | URL template, e.g. 'https://erp.example/shipments?id=${shipment_id}&tenant=${param.tenant_id}'. Empty = editor hint only. |
| `mode` | enum | `inline` | inline = iframe (plus small 'open in a new tab' link and reload button), button = only a button that opens the URL, both = iframe plus button. |
| `openTarget` | enum | `tab` | How the button/link opens: tab = new tab (noopener), window = popup sized windowWidth x windowHeight, reused by windowName. |
| `height` | string | `100%` | CSS height of the iframe ('100%' default, or '600px'). The iframe also flexes to fill the cell. |
| `sandbox` | boolean | `true` | String; anything but 'false' sandboxes the iframe with sandboxFlags. |
| `requireSelection` | boolean | `false` | String 'true': do not load until the listenTo variable holds a row (even if the URL has no ${column}). |
| `sandboxFlags` | string | `allow-scripts allow-forms allow-popups allow-same-origin` | Space-separated sandbox rights when sandbox is on. Without allow-same-origin the target cannot use its cookies/session (login breaks). |
| `buttonLabel` | string |  | Button caption (modes button/both); 't:key' allowed. Default 'Open the external application'. |
| `windowWidth` | number | `1200` | String: popup width px (openTarget window). |
| `windowHeight` | number | `800` | String: popup height px (openTarget window). |
| `windowName` | string |  | Popup window name (openTarget window); the same name reuses the same window. Empty = '_blank'. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (source of ${column} in the URL). Empty = 'capiscoSelectedRow' (row last selected in any aggrid/table/list). |

**Events:** emits none; listens to `row-selected (also polls listenTo every 1 s)`.

**Pitfalls:**

- Most applications forbid embedding (X-Frame-Options / CSP frame-ancestors): the frame stays blank - use mode 'button'.
- ${filter.x}/${input.x} that are empty count as missing and block loading.
- Only the selected row (listenTo) feeds ${column}; there is no queryName - on detail pages use ${param.x} or a selection.
- The URL is not URL-encoded; values with spaces/& break the query string.

Minimal example:

```json
{
  "id": "iframe-erp",
  "type": "iframe",
  "properties": {
    "url": "https://erp.example.internal/shipments?id=${shipment_id}",
    "mode": "button"
  }
}
```

## Field/value table (`keyvalue`)

Two-column label/value table for ONE record (order header, shipment details). Use it for a quick, unformatted field list; use contentviewtable when you need per-value formatting (badges, links, dates, mapping lists, copy), aggrid/table for many rows, list for a clickable list of records.

**Data:** a page query (property `queryName`), one row. Columns: ``.

1) properties.queryName -> first row of the named page query (if the page defines it); 2) component.dataset + properties.query -> own call POST /api/datasets/{id}/query with limit 1, ${...}/{{...}} resolved SQL-safe against window[listenTo]; reloads on row-selected (only if the resolved SQL changed), appbuilder-filters-changed, appbuilder-data-changed; 3) otherwise the selected row (row-selected detail.data or window[listenTo], default 'capiscoSelectedRow'). In edit mode without data a sample record is shown.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Widget header text; 't:key' translated. Empty = no header. ${...} is NOT resolved here. |
| `fields` | json-array |  | JSON string (an array is accepted) listing the rows to show, in order. Empty or invalid JSON = every column of the record (up to dataLimit) with the column name as label. |
| `labelWidth` | string | `40%` | CSS width of the label column, e.g. '40%' or '180px'. Empty -> '40%'. |
| `dataLimit` | number | `100` | Max number of rows (fields) shown, stored as string. Invalid or <=0 -> 100. Applies to both configured and automatic field lists. |
| `showEmpty` | boolean | `true` | String flag; anything but 'false' is on. On: empty values are listed as '-'. 'false': rows whose value is empty/null are hidden. |
| `striped` | boolean | `true` | String flag; anything but 'false' is on: alternate row shading. |
| `emptyText` | string |  | Text when there is no record; 't:key' allowed. Fallback 'No record selected'. |
| `queryName` | string |  | Named page query; first row is the record. Preferred source. |
| `dataset` | string |  | Dataset id (as string) for the own SQL query fallback; only used together with properties.query and when queryName is not an existing page query. |
| `query` | string |  | Own SQL (fallback). Only the first row is used (request limit 1). ${field} of the selected row, ${param.x}, ${filter.x}, ${input.x} and {{...}} are substituted with quotes doubled. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (used as record in path 3 and for placeholders in path 2). |

**Events:** emits none; listens to `row-selected (detail.data becomes the record in selection mode; own query reloads if its resolved SQL changed)`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- Values are shown raw: objects become JSON, booleans 'true'/'false', no number/date/currency formatting and no mapping lists - use contentviewtable for that, or a template.
- Without queryName and without dataset+query it shows the SELECTED row of another widget; nothing appears until a row is selected.
- Code smell: KeyValueComponent's parseFields helper calls useTranslation() inside the per-entry map callback (a hook inside useMemo). With a non-empty object/string fields list this can break React's hook order on re-render; not verified at runtime - test a page with configured fields in the viewer.
- dataset+query is ignored whenever queryName names an existing page query.

Minimal example:

```json
{
  "id": "keyvalue-1",
  "type": "keyvalue",
  "content": "Order",
  "properties": {
    "queryName": "orderDetail",
    "fields": "",
    "labelWidth": "40%",
    "dataLimit": "100",
    "showEmpty": "true",
    "striped": "true"
  }
}
```

## Flow diagram (`sankey`)

Flow (Sankey) diagram of quantities moving from sources to targets through stages, e.g. source -> campaign -> outcome; nodes arise from the names, identical edges are summed. Use sankey for directed acyclic flows; chord for mutual flows between peers (cycles allowed), funnel for a single linear path, graph for relationship networks.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

One row per flow. Rows with empty source/target or value <= 0 are skipped (counted); self-loops are skipped. A cycle (A->B->A) is detected and shown as a message naming the cycle instead of a chart. Node colours by first appearance. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Flow diagram` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Flow diagram'. createNew sets 'Flow diagram'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `sourceField` (required) | string |  | Source column. Empty -> 'source'. |
| `targetField` (required) | string |  | Target column. Empty -> 'target'. |
| `valueField` (required) | string |  | Positive numeric value column. Empty -> 'amount'. |
| `dataLimit` | number | `1000` | Stored as string (e.g. '1000'), parsed with parseInt; unparsable -> 1000. Also applied to named-query rows: only the first N rows are evaluated, with a notice. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. sourceField -> 'source', targetField -> 'target', valueField -> 'amount'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Node names are global: the same text in two stages (e.g. 'Newsletter' as source and as campaign) becomes one node and can create a cycle - prefix stage names in SQL.
- Cycles render an error message instead of the chart.

Minimal example:

```json
{
  "id": "sankey-1",
  "type": "sankey",
  "content": "Source to outcome",
  "properties": {
    "queryName": "campaignFlows",
    "sourceField": "from_node",
    "targetField": "to_node",
    "valueField": "order_count"
  }
}
```

## Funnel (`funnel`)

Ordered stages (max 7) as horizontal bars with share of the first stage and drop from the previous stage (e.g. created -> reviewed -> approved). Use funnel for sequential conversion; chart for unordered categories, waterfall for signed contributions to a total.

Two modes: 1) stages JSON (non-empty) -> each stage reads 'field' from the FIRST result row or uses a literal 'value' (works without any query); 2) stages empty + labelField + valueField -> one stage per result row in row order. Data paths: queryName, else dataset+query (substituteVarsSql: ${...} placeholders, no {{...}}, listenTo row; no 'no data source' error). Reloads on row-selected/filters/data-changed. Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback title when label is empty (createNew ''). Same resolution as label. |
| `label` | string | `Funnel` | Title (createNew 'Funnel'); t:key allowed; ${field} and {{...}} are resolved against the FIRST result row. |
| `description` | string |  | Optional author caption under the title; empty or blank = no extra line. t:key allowed. |
| `queryName` | string |  | Named page query (createNew ''). |
| `query` | string |  | Own SQL with component.dataset; ${field} (listenTo row), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}; {{...}} NOT resolved. |
| `stages` | json-array | `[   {     "label": "Visited",     "field": "visited"   },   {     "label": "Reviewed",     "field": "reviewed"   },   {     "label": "Paid",     "field": "paid"   } ]` | JSON array as STRING. createNew sets a 3-stage sample ([{label:'Visited',field:'aufgerufen'},...]). Non-empty -> JSON mode (row mode is ignored). Invalid JSON shows an error. More than 7 stages are cut with a notice. |
| `labelField` | string |  | Row mode label column (only when stages is empty). |
| `valueField` | string |  | Row mode value column (only when stages is empty). |
| `format` | enum | `compact` | Value format (createNew 'compact'). Panel offers compact/integer/decimal; the formatter also accepts the others. |
| `decimals` | number | `1` | Decimals 0..6 (string, createNew '1'). |
| `dataLimit` | number | `1000` | Own query row limit (string, createNew '1000'). |
| `listenTo` | string |  | Selection window variable for own-query ${field} (createNew ''; empty -> 'capiscoSelectedRow'). |
| `labelWidth` | number |  | Width of the stage-name column in px (min 40, at most 60 % of the widget). Empty = as wide as the longest name, at most 40 %; longer names wrap onto two lines (full name on hover). The bars use the room between the names and the figures. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- createNew pre-fills 'stages' with sample JSON; for row mode you MUST set stages to '' or labelField/valueField are ignored.
- Stage values come from the FIRST result row only in JSON mode.
- Stage labels in the JSON are not translated (no t: support); the title (label) is.
- Max 7 stages (size of the ordinal colour scale); more are dropped with a notice.
- Own query does not resolve {{...}} bindings.

Minimal example:

```json
{
  "id": "funnel-1",
  "type": "funnel",
  "properties": {
    "label": "Review funnel",
    "queryName": "reviewFunnel",
    "stages": "[{\"label\":\"Created\",\"field\":\"created_count\"},{\"label\":\"Reviewed\",\"field\":\"reviewed_count\"},{\"label\":\"Approved\",\"field\":\"approved_count\"}]"
  }
}
```

## Gauge (`gauge`)

Semicircular dial for ONE value against a bound (max), with optional target marker and status colour + status word from thresholds (e.g. queue utilisation, SLA attainment). Use gauge when the value is meaningful relative to a limit; bignumber/stat for a plain key figure, progress for a simple bar/ring percentage.

Each of value/max/target: the *Field of the first row wins if present and not null; otherwise the literal property (which may contain ${field}/{{...}} resolved against the first row) is used. Works without a query using literals. Data paths: queryName, else dataset+query (substituteVarsSql, no {{...}}, listenTo row). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback title when label is empty (createNew ''). |
| `label` | string | `Gauge` | Title (createNew 'Gauge'); t:key; ${field}/{{...}} from the first row. |
| `description` | string |  | Optional author caption under the title; empty or blank = no extra line. t:key allowed. |
| `queryName` | string |  | Named page query (createNew ''). |
| `query` | string |  | Own SQL with component.dataset; ${...} placeholders, no {{...}}. |
| `valueField` | string |  | Value column of the first row. |
| `value` | string |  | Literal value or placeholder text (createNew '68'), used when valueField gives nothing. |
| `max` | string | `100` | Bound (createNew '100'); fallback 100. Literal or placeholder. |
| `maxField` | string |  | Bound column of the first row. |
| `target` | string |  | Target marker (createNew '80'); empty = no marker. |
| `targetField` | string |  | Target column of the first row. |
| `format` | enum | `decimal` | Hero number format (createNew 'decimal'); panel offers decimal/integer/compact. |
| `decimals` | number | `0` | 0..6 (string, createNew '0'). |
| `unit` | string |  | Unit text after the value; t:key and first-row placeholders allowed. |
| `thresholds` | json-array | `[   {     "max": 50,     "status": "good"   },   {     "max": 80,     "status": "warning"   },   {     "max": 100,     "status": "critical"   } ]` | JSON array as STRING (createNew good<=50, warning<=80, critical<=100). 'max' is in PERCENT of the bound; sorted ascending; first entry with utilisation% <= max wins, above all -> last entry. Invalid entries are dropped; invalid JSON shows an error. |
| `dataLimit` | number | `1000` | Own query row limit (string, createNew '1000'). |
| `listenTo` | string |  | Selection variable for own-query ${field} (createNew ''; empty -> 'capiscoSelectedRow'). |
| `legendLine` | string | `true` | false = no line under the gauge (status word, utilisation, limit); the values stay in the tooltip and the table. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- createNew sets value '68' and target '80': when valueField yields nothing (no row, NULL) the literal 68 is shown as if it were data. Clear 'value' and 'target' when using fields.
- Threshold 'max' values are percent of the bound, not absolute values.
- Only the first result row is used.
- Own query does not resolve {{...}} bindings.

Minimal example:

```json
{
  "id": "gauge-1",
  "type": "gauge",
  "properties": {
    "label": "Queue utilisation",
    "queryName": "queueStats",
    "valueField": "open_cases",
    "value": "",
    "maxField": "capacity",
    "target": ""
  }
}
```

## Graph (`graph`)

Interactive network (cytoscape) of relations between entities, e.g. suppliers-products-warehouses around an order; nodes coloured by type, edge width by weight; clicking a node/edge publishes a selection; optional dashed/dotted edges per row (edgeStyleField, e.g. planned vs existing route); viewers can hide node types via the legend and single nodes via a 'hide on click' toolbar toggle without the layout moving. Graph v2 (all optional, off by default): icons from the installation's icon library per value/type (e.g. product group), corner badges (country flags), status highlight per value (ring in the status colour; the old glow only on request) plus a focus ring for the page's own entity, edge colour by a value (delivered/delayed/cancelled) with formatted amount captions, node/edge tooltips, a viewer control panel (layout, straight/curved, max edges, sliders), an own date range written to page parameters, fullscreen and double-click expansion of a node's neighbourhood. Graph styles (graphStyle): classic (default, the original drawing), outline, solid and card - a style changes only the drawing, every property works the same in each. Use graph for link analysis; sankey for directed flow volumes between stages, chord for flow volumes between peers.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``, ``, ``, ``, ``, ``, ``, ``, ``, ``.

format 'edges': one row per edge. format 'agtype': Apache AGE results (columns holding vertex/edge objects with id, label, properties, start_id/end_id); node caption = properties.name/title/label, node type = AGE label. Paths: queryName (named page query; if missing the widget shows a 'binding missing' error, no fallback) else dataset+query (resolveAllSql with window.capiscoSelectedRow - listenTo is NOT supported; no row limit is sent). Own query reloads (forced) on row-selected, appbuilder-filters-changed, appbuilder-data-changed; the reload button re-runs either path. In the builder the own query is never executed (sample graph). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed. Node labels sit below the node on a surface plate; edge labels run along the edge (autorotate) on a plate and disappear when zoomed out too far to read. Viewer-side hiding (legend type toggle, 'hide on click' toolbar mode with a 'Hidden: <label> x' chip strip and 'Show all') only toggles display: positions stay, the layout is not re-run, and the table twin still lists every edge. Node values (icon/badge/highlight) are collected per node from the column of the side the node stands on: the first non-empty value over all rows wins. In AGE mode the source*Field name is read from the node properties. Looks (icons arriving, colours, captions, straight/curved, node size) are applied to the live drawing without a new layout run; only new data rebuilds and re-lays out the graph. Expansions (double-click) add nodes around the clicked node without a layout run and are dropped when the data reloads.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Graph` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Graph'. createNew sets 'Graph'. |
| `format` | enum | `edges` | Data shape (createNew 'edges'). Anything but 'agtype' is treated as edge list. |
| `sourceField` (required) | string |  | Edge-list source id column (createNew ''; empty -> 'source'). |
| `targetField` (required) | string |  | Edge-list target id column (createNew ''; empty -> 'target'). |
| `layout` | enum | `cose` | cytoscape layout (createNew 'cose'); 'radial' = rings around the focus node(s) (else the best connected node) on ellipses shaped like the nodes, no overlap; empty = 'radial' for graphStyle 'card', else 'cose'; unknown -> cose. |
| `maxNodes` | number | `300` | Node cap (string, createNew '300'), clamped 2..5000; keeps the highest-degree nodes and edges between them, with a notice. |
| `graphStyle` | enum | `outline` | How the graph is DRAWN; data, mapping, badges, highlight, edges, tooltips, panel, range, fullscreen, selection and expand work the same in each. 'classic' (also absent/unknown): the original coloured circles. 'outline': discs in the surface colour with a 1.5px ring in the toned type colour and a line glyph; status = thin outer ring + status mark (upper right); round flag chip lower right. 'solid': filled discs in a muted type colour with a white glyph, status mark in the corner, gentle arcs. 'card': rounded cards (icon tile, name, muted second line: flag + code + category), width of edges by amount, radial layout around the focus node by default. In outline/solid/card: neutral grey edges with the outcome (edgeColors) in the arrow head and in a caption pill (approved-like outcomes only colour the arrow), the application accent for the focus node and the selection, focus mode (selecting a node dims everything outside its neighbourhood), no glow. createNew writes 'outline'. |
| `toolbar` | enum | `on` | The graph's own slim toolbar inside the canvas (line icons, pills). 'on' (full): arrangement as a 3-way icon segment (radial / in levels / free = drag nodes, positions stay), density segment (compact / standard / wide - spacing and node size computed per style), a View popover (switches: amounts on edges, node captions, curved edges, plus controlSwitches), a Filter & find popover (strongest connections Top 10 / Top 25 / all, node type-ahead search that selects and centres a node, also inside bundles) and the overview-map toggle; then zoom out/in, fit, hide-on-click, reload, full screen. 'basic': only the last group. 'off': no toolbar (wheel/pinch zoom still works). Absent: 'on' if the legacy controlPanel was on, else 'basic' - so existing pages keep their buttons. createNew writes 'on'. Viewer state only, never saved. |
| `queryName` | string |  | Named page query (for AGE use a page query of type cypher). If set but undefined on the page -> error, no fallback. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `query` | string |  | Own SQL/edge list (only without queryName). {{...}} and ${field} of window.capiscoSelectedRow, ${param.x}, ${filter.x}, ${input.x}. |
| `sourceLabelField` | string |  | Source node caption column (default: the id). |
| `targetLabelField` | string |  | Target node caption column. |
| `sourceGroupField` | string |  | Source node type column -> colour slot + legend. |
| `targetGroupField` | string |  | Target node type column. |
| `edgeLabelField` | string |  | Edge caption column. Drawn small along the edge (autorotate) on a surface-coloured plate, slightly off the line. |
| `edgeStyleField` | string |  | Edge-list only: column with the line style per row - 'solid', 'dashed' or 'dotted' (case-insensitive; anything else or empty = solid). E.g. dashed = planned route, solid = existing route. In aggregate mode the first row of a (source, target) pair decides; use edgeMode 'evidence' to draw each row with its own style. |
| `weightField` | string |  | Edge weight column; in aggregate mode weights of identical pairs are summed (without weightField the duplicate count increases the weight). |
| `edgeMode` | enum | `aggregate` | 'aggregate' merges rows with the same (source, target); 'evidence' keeps every row as its own edge and uses stable hash colours per type. |
| `groupReferenceListId` | string |  | Mapping list id (number as string) for type labels (textValue/displayValue, t: allowed) and colours (iconColor/backgroundColor, #rrggbb) of node types. |
| `nodeColors` | json-object |  | Inline colour per node type (group), JSON text, e.g. {"Supplier":"#2f736d","Warehouse":"#8a6725"}; wins over groupReferenceListId and the automatic slot. Keys match case-insensitively. |
| `selectionName` | string |  | Optional separate selection context (^[A-Za-z][A-Za-z0-9_]{0,79}$). When set, clicks do NOT touch capiscoSelectedRow but write window.appBuilderRecordSelections[name] and emit appbuilder-record-selected; also adds an 'inspect' dropdown of nodes/edges. |
| `legendToggle` | enum | `true` | Legacy default of legendFilter: 'false' turns the filtering legend off when legendFilter is absent. |
| `iconSet` | enum | `line` | Built-in icon family: 'line' (default; one consistent line icon set, stroked in the node's colour) or 'illustrated' (the earlier full-colour pictures; keys only the line set has stay line icons). Uploaded icons replace a key in either set. |
| `highlightEffect` | enum | `ring` | classic style only: 'ring' (default) = border ring in the status colour; 'glow' = the earlier soft halo. Other styles never glow. |
| `nodeIcons` | enum | `false` | 'true'/'on': nodes are drawn as icons from the icon library (Reference lists -> Icon library: built-in icons (line set by default, see iconSet; e.g. keys device, computer, phone, email, ip, person, account, wallet, location, address, alert, unknown; plus admin uploads, which may replace a built-in key). Resolution per node: icon value via iconMapping -> iconListId entry iconName -> the value itself as key -> node type via typeIcons -> group reference list entry iconName -> the type itself as key (aliases like mobile work) -> defaultIcon -> plain coloured circle. Any icon picker name (Lucide 'User', 'fa-user', 'FaUser') is drawn white on a disc in the type colour. Absent: off in graphStyle classic (old circles), ON in outline/solid/card (a line glyph per node); 'false' switches it off in every style. |
| `sourceIconField` | string |  | Edge-list column whose value picks the SOURCE node's icon (e.g. source_category). Empty = use the node type. |
| `targetIconField` | string |  | Column whose value picks the TARGET node's icon. |
| `iconMapping` | json-object |  | Inline map icon value -> icon key, JSON text, keys case-insensitive. Example {"web":"computer","app":"phone"}. |
| `iconListId` | string |  | Mapping (reference) list id: entry sourceValue = icon value, iconName = icon key or icon picker name, iconColor = disc colour for picker names. |
| `typeIcons` | json-object |  | Fallback icon per node type (group), JSON text, e.g. {"Supplier":"account","Warehouse":"location"}. Not needed when the type already names a library key. Icon picker names (Lucide, e.g. Factory, Lightbulb) work too. |
| `defaultIcon` | string |  | Icon key for nodes nothing else matched (e.g. 'unknown'); empty = plain circle. |
| `badgeKind` | enum | `flag` | How the badge value is drawn: 'flag' = country flag of an ISO alpha-2/alpha-3/numeric code as a small ROUND chip (no flag for other values; in outline/solid/card also a pill 'round flag + country name' under the hovered/selected node, code as its tooltip; card style shows flag + code on the card's second line), 'text' = short label (max 4 chars), 'icon' = icon library key. |
| `sourceBadgeField` | string |  | Badge value column for source nodes (e.g. customer_country). |
| `targetBadgeField` | string |  | Badge value column for target nodes (e.g. warehouse_country). |
| `sourceHighlightField` | string |  | Column whose value highlights a source node. Drawn as a ring in the status colour (classic: border ring, other styles: thin outer ring plus a status mark with a shape per level); highlightEffect 'glow' restores the halo in classic. |
| `targetHighlightField` | string |  | Same for target nodes. Drawn as a ring in the status colour (classic: border ring, other styles: thin outer ring plus a status mark with a shape per level); highlightEffect 'glow' restores the halo in classic. |
| `highlightColors` | json-object |  | Status colour per highlight value (#rgb/#rrggbb), JSON text, case-insensitive, e.g. {"failed":"#c02f2f","delayed":"#a2670f"}. Unmapped values are not highlighted. Without entries every true-ish value (anything but '', 0, false, no, n, none, null, off, -) is highlighted: classic in highlightColor, the other styles in the house status colour of its level. The value's words (else the colour's hue: red, amber, green) choose the shape of the status mark: fail/reject/error/critical/block/denied/outage/unavailable/severe/down/stopped = disc with '!', warn/delay/degrad/pending/paused/open = triangle with '!', valid/healthy/approv/success/complet/available/ok/okay/good/up/done/passed/running/active = disc with a tick, anything else = plain dot. |
| `highlightColor` | string |  | Default status colour (#rrggbb) for true-ish values when highlightColors is empty; empty = theme critical red. |
| `focusNode` | string |  | Node id(s) of the page's own entity (e.g. the order's customer), drawn with a ring. Placeholders ${param.x}, ${field} (of window.capiscoSelectedRow) and {{...}} are filled; several ids comma separated; re-read on page-param-changed / row-selected. |
| `focusColor` | string |  | Ring colour of the focus node (#rrggbb); empty = first categorical colour (classic) or the application accent (other styles). |
| `edgeColorField` | string |  | Edge-list column whose value colours the edge (e.g. delivery_status delivered/delayed/cancelled). In aggregate mode a merged edge takes the value that comes LAST in edgeColors' written order (or the list's order), so write them in rising importance. Mapped values are added to the legend. Without a mapping hit the edge keeps the sequential weight colour. |
| `edgeColors` | json-object |  | Edge colour per value, JSON text, e.g. {"delivered":"#2e7d32","delayed":"#e67e22","cancelled":"#c62828"}. An edge value without an entry here or in edgeColorListId that equals a node type (or a nodeColors key) is drawn in that node type's colour, so one category keeps one colour. |
| `edgeColorListId` | string |  | Mapping list id for edge colours (backgroundColor, else iconColor/textColor; label textValue/displayValue in the legend). edgeColors wins over it. |
| `edgeLabelFormat` | enum | `text` | Format of the edge caption (edgeLabelField). Numeric formats show the SUM of merged rows in aggregate mode; digits in the UI language's format; dates in the browser's time zone. |
| `edgeCurrency` | string |  | ISO currency for edgeLabelFormat 'currency' (e.g. 'USD' -> '$ 166'); empty and no edgeCurrencyField = 2 decimals without symbol. |
| `edgeCurrencyField` | string |  | Column with the currency code per row (first row of a merged edge); edgeCurrency wins when both are set. |
| `edgeCurve` | enum |  | Edge geometry; viewers can switch it in the control panel. Empty = the style's default: curved for classic and solid, straight for outline and card. In outline/solid/card 'curved' draws gentle arcs, parallel edges fan out. |
| `showNodeLabels` | enum | `true` | Node captions on/off (viewer 'Values' switch starts here). |
| `showEdgeLabels` | enum | `true` | Edge captions on/off (viewer 'Amounts' switch starts here). |
| `maxEdges` | number |  | Show at most N edges, heaviest first (nodes that only hung on dropped edges disappear); empty/0 = all. Viewer can change it. |
| `nodeScale` | number | `1` | Node size factor 0.5..2.5 (viewer slider starts here). Icon nodes are at least 34 px before scaling. |
| `sizeField` | string |  | Column with a numeric value per node that sets its diameter instead of the degree (e.g. revenue). Read for source nodes, and for target nodes unless targetSizeField is set. Nodes without a value get the smallest size. |
| `targetSizeField` | string |  | Size column for target nodes when it differs from sizeField (edge lists name source and target columns separately). |
| `sizeScale` | string | `sqrt` | How a size value maps to the diameter: sqrt (area proportional, default) \| linear \| log (long tails). |
| `captionSize` | number |  | Node caption font size in px (8..24). Empty = the style default (11). |
| `captionMaxWidth` | number |  | Node caption width in px before it is cut with an ellipsis (40..400). Empty = the style default (90 classic, 110 other styles). |
| `nodeTooltipFields` | json-array |  | Tooltip lines for nodes (hover). Each {field, targetField?, label?, format?, currency?}: target nodes read targetField when given; label may be a t:key; format as edgeLabelFormat; currency = ISO code or a column name. No list = no tooltip. |
| `edgeTooltipFields` | json-array |  | Tooltip lines for edges, same structure without targetField; values from the edge's (first) row. |
| `sourceTitleField` | string |  | Column(s) whose value names a SOURCE node in its tooltip and node card instead of its caption (e.g. a full product name); a comma list takes the first non-empty column of the node's row. The drawn caption stays sourceLabelField. |
| `targetTitleField` | string |  | Same for TARGET nodes, e.g. 'supplier_name, warehouse_name, carrier_name' - one column per kind of node, each empty for the other kinds. |
| `nodeDetailFields` | json-array |  | Lines of the node card (a click on a node): same structure as nodeTooltipFields plus copy (true = a copy button next to the value). Empty = the tooltip lines. The card opens when nodeDetailFields or nodeActions is set (or nodeCard 'true'); a click on the canvas or its X closes it. format also takes a series format text (currency:GBP:0, decimal:1, percent:0). |
| `nodeActions` | json-array |  | Actions of the node card (max 12). A page link {label, icon?, link: {pageId, params: {urlParam: column of the node's row}, constParams?, requiredParams?, openIn?: 'window'}} - drawn as a link and left out when a required parameter is empty for the node; the row also carries nodeId, nodeLabel and nodeGroup, so params {item: 'nodeId'} pass the node's own id on either side. A workflow {label, icon? (Lucide name), workflow: {workflowName \| workflowId, confirmationRequired?, requestFields?, additionalPayload?, inputVariableName?}, refreshQueries?} runs like a button with the node's row as selectedRow. Or a built-in {action: 'isolate'} (only the node and its neighbours stay, a chip shows everything again), {action: 'hide'}, {action: 'copy', field}. groups (node types, case-insensitive) and side ('source' \| 'target') limit an action. icon of a built-in: user \| search \| document \| folder (else an arrow). label 't:' allowed. |
| `nodeCard` | enum | `false` | 'true' opens the node card on click also without nodeActions / nodeDetailFields (then with the tooltip lines). |
| `controlPanel` | enum | `false` | LEGACY switch of the former settings column (there is no left panel any more). Read only when 'toolbar' is absent: 'true'/'on' = toolbar 'on' (full), otherwise toolbar 'basic'. |
| `controlSwitches` | json-array |  | Data switches shown in the toolbar's View popover (toolbar full) as segmented pills; each writes a page parameter (setPageParam; queries re-run and read ${param.<param>}). Each {param, label (t: allowed), options}: options as 'value=Label, value2=Label2' text or [{value,label}]. |
| `dateFromParam` | string |  | Page parameter for the start date (YYYY-MM-DD). With dateToParam the toolbar shows from / to / days inputs that write both parameters; the own query or page query reads ${param.<name>}. |
| `dateToParam` | string |  | Page parameter for the end date (YYYY-MM-DD, included). |
| `dateDefaultDays` | number |  | In view mode, when both date parameters are empty, sets to = today and from = today - (days-1). The range itself is ONE range-picker button above the graph (presets 24 h, 7, 30, 90 days counted back from today, or a custom from/until pair). |
| `toolbarPosition` | enum | `top-right` | Corner of the canvas the toolbar floats in; popovers open away from the edge. The overview map takes the bottom-right corner (bottom-left when the toolbar is there). |
| `layoutDefault` | enum |  | Arrangement the viewer starts with (toolbar). Empty = the 'layout' property. 'free' starts with the configured layout and then keeps positions. |
| `densityDefault` | enum | `standard` | Density the viewer starts with (toolbar). Multiplies layout spacing and node size; nodeScale stays the base factor. |
| `minimap` | enum | `false` | Overview map (bottom corner, dots in the node colours, the visible part framed; click or drag moves the view) open at start. Toolbar 'on' only; viewers toggle it there. |
| `legendFilter` | enum |  | Legend as filter chips above the canvas: one pill per node type (dot in the drawn colour, count of entities - a bundle counts its members) and, with edgeColorField, one per outcome (line mark, count of rows); a click hides/shows those nodes or just those edges (pill dashed and struck through while off). Absent = legendToggle (default on). 'false': a plain legend. |
| `styleByNodeCount` | json-object |  | Style limits, e.g. {"card": 25}: above that many DRAWN nodes (after bundling, before opening bundles or expanding) the graph uses styleFallback instead. One step only. Decided per data load, so opening a bundle never switches the style. |
| `styleFallback` | enum | `outline` | Style used above a styleByNodeCount limit (default outline; for outline itself classic). |
| `bundleTypes` | string |  | Node types (group values, comma list or JSON array, case-insensitive), e.g. 'other_product': nodes of such a type that hang on EXACTLY the same neighbours collapse into one node '+N <type label>' (dashed ring, count chip, the members' line icon, highlight if any member has one) with merged edges (weights and caption sums added, outcomes combined). Click or double-click opens the bundle in place (members on a ring where it was, no new layout); the tooltip lists the first 8 members; the toolbar search finds members and opens their bundle. Never bundled: the focusNode, nodes linked to another candidate, groups smaller than bundleMin. |
| `bundleLabel` | string |  | Caption of a bundle in the page's own words with {{count}} (and {{type}}), e.g. '+{{count}} other products' - for a real plural; a t:key (its text holds {{count}}) or a JSON object per type ({"other_product": "t:page.otherProducts"}, keys case-insensitive). Empty: the default '+N <type label>'. |
| `bundleMin` | number | `3` | Smallest group of alike nodes that becomes a bundle (>= 2). |
| `selectionParam` | string |  | Page parameter written on node/edge click (in addition to the selection), e.g. 'nodeKey'; other widgets and queries react via ${param.nodeKey}. |
| `selectionParamField` | string | `nodeId` | Field of the click selection written to selectionParam (nodeId, nodeLabel, nodeGroup, or a row column in aggregate mode). |
| `expandQuery` | string |  | SQL run on double-click of a node, on the tile's dataset (component.dataset - also required when the graph reads a page query; registered statement in view mode). Placeholders ${nodeId}, ${nodeLabel}, ${nodeGroup} and the node's row fields (aggregate mode). Must return rows in the graph's own shape (same source/target/... columns). New nodes/edges are merged (known ones kept) and placed around the clicked node without a new layout run; a status line reports what was added. |
| `expandMaxNodes` | number | `max(maxNodes, 500)` | Total node limit while expanding (2..5000); nodes beyond it are counted in the status line, not drawn. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits `row-selected (without selectionName; detail = {data, componentId}; also sets window.capiscoSelectedRow). Node click data = first source row of the node (aggregate mode only) + nodeId, nodeLabel, nodeGroup, degree, selectionKind:'node'; edge click data = edge row + edgeId, source, target, selectionKind:'edge'`, `appbuilder-record-selected (with selectionName; detail = {source: selectionName, data, componentId}; data null when cleared)`, `page parameter <selectionParam> via setPageParam on click (page-param-changed)`, `page parameters <dateFromParam>/<dateToParam> and controlSwitches params via setPageParam`; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`, `page-param-changed (own-query path: reload only if the filled statement changed; focusNode and the date inputs re-read)`.

**Pitfalls:**

- Without selectionName, a node click overwrites window.capiscoSelectedRow (the page's main selection) and emits row-selected, which reloads every widget listening to it - including this graph's own query. Use selectionName on detail pages to keep the order selection intact.
- Own query ignores listenTo (always capiscoSelectedRow) and sends no row limit; bound the SQL yourself.
- In the builder the own query is not executed; only named page queries show real data there.
- Evidence mode node clicks do not carry the source row columns (only nodeId/label/group/degree).
- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. sourceField -> 'source', targetField -> 'target'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Hidden nodes / types are viewer state only (not saved, reset on page reload); they stay in the table twin and the inspect dropdown. The reload button or a filter change keeps hidden ids that still exist in the new data.
- In 'hide on click' mode a node tap hides the node and does NOT publish a selection; switch the toolbar toggle off to select again. Edge taps still select.
- Old pages keep their look: icons, badges, glow, edge colours, tooltips, date range and expand are all off until their properties are set. The basic toolbar (zoom, fit, hide, reload, full screen) sits inside the canvas; the former settings column is gone (controlPanel maps onto toolbar 'on').
- Icon keys are lowercase ([a-z0-9._-]); uploads are installation-wide and are NOT carried by staging/releases - upload the same key on each environment (built-in keys always exist).
- badgeKind 'flag' draws nothing for values that are no country code; use 'text' for other short values.
- expandQuery needs component.dataset even when queryName drives the graph; without it double-click does nothing. In evidence mode the node's row fields are not offered as placeholders (only nodeId/nodeLabel/nodeGroup).
- dateFromParam/dateToParam only show the range picker when both are set; the query must actually use ${param.<from>}/${param.<to>} to change.
- Edge colours of merged edges follow the mapping ORDER (later wins), not the row order.
- Bundles and outcome filters are viewer state: a data reload closes opened bundles only when the data changed; the bundle id depends on type + neighbour set.

Minimal example:

```json
{
  "id": "graph-1",
  "type": "graph",
  "content": "Supplier network",
  "properties": {
    "queryName": "supplierLinks",
    "format": "edges",
    "sourceField": "supplier_id",
    "targetField": "product_id",
    "layout": "cose",
    "maxNodes": "300"
  }
}
```

## Grid (heatmap) (`heatmap`)

Colour grid (heatmap) of one aggregated value over two category axes, aggregated in the browser from raw rows (e.g. orders by weekday x hour, return rate by customer_country x channel). Use heatmap to see patterns by colour; use pivot when exact numbers, totals and database-side aggregation matter; use confusion for a 2x2 classifier matrix.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

Rows may be raw or pre-aggregated (one row per cell + agg='sum'). Multiple rows per cell are combined with agg. Categories: ordered per axis by xSortField/ySortField when set, else by xOrder/yOrder (default auto: numeric or number-prefixed labels ascending, otherwise query order). Empty cells are drawn in the neutral plane colour. Cell labels appear only when they fit; tooltip shows value and row count. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=rowLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, rowLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Grid` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Grid'. createNew sets 'Grid'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `xField` (required) | string |  | Column for the x categories. Empty -> 'time_window' (sample column). |
| `yField` (required) | string |  | Column for the y categories. Empty -> 'day' (sample column). |
| `valueField` | string |  | Numeric column to aggregate. Empty -> 'amount'. Not needed for agg='count'. Non-numeric values are ignored (a cell with only non-numeric values is empty). |
| `agg` | enum | `sum` | Cell aggregation. count = number of rows per cell (valueField ignored). |
| `maxCells` | number | `2500` | Stored as string (createNew '2500'), parseInt, min 1. Above x*y > maxCells both axes are cut proportionally, keeping the categories with the largest total \|value\| (count for agg=count); a notice says so. |
| `diverging` | boolean | `false` | Stored as string; only 'true' switches to a diverging scale around the MEAN of the cells (for deviations). Default sequential scale anchored at 0 for non-negative data. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `xOrder` | enum | `auto` | Order of the x categories. auto: all numeric -> ascending, all starting with a number ('1 Mon', '2 Tue', '10-20') -> natural ascending, otherwise the query's order (first appearance). natural: always natural ascending (2 before 10, case-insensitive). query: first appearance in the rows. |
| `xSortField` | string |  | Optional numeric column whose smallest value per x category orders the categories ascending (e.g. result_ord); takes precedence over xOrder, categories without a value follow in xOrder order. Lets text labels keep a business order without a visible number prefix. |
| `yOrder` | enum | `auto` | Order of the y categories, as xOrder (e.g. weekday labels '1 Mon' ... '7 Sun' sort Monday first under auto). |
| `ySortField` | string |  | Optional numeric sort column for the y categories (e.g. day_no 1-7), as xSortField. |
| `rowLimit` | number | `20000` | Row limit of the OWN query (string, parseInt). Heatmap reads rowLimit, NOT dataLimit. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `valueFormat` | string |  | Number format of cell labels, scale and tooltip as a series format text: integer \| decimal:N \| percent:N \| compact:N \| currency:CCC[:N]. Empty: values as delivered. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. xField -> 'time_window', yField -> 'day', valueField -> 'amount'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- The row limit property is 'rowLimit' (not dataLimit like the other chart widgets); dataLimit is ignored here.
- agg='avg' over pre-aggregated rows averages the row values (not weighted) - pre-aggregate exactly one row per cell or send raw rows.
- diverging must be the string 'true'; it centres on the mean of the visible cells, not on 0.
- Numeric-looking category values (e.g. hour 0..23) are sorted numerically; text categories keep query order -> ORDER BY.
- Aggregation happens in the browser over at most rowLimit rows: large raw tables are truncated silently at the SQL limit (only maxCells truncation is noted).

Minimal example:

```json
{
  "id": "heatmap-1",
  "type": "heatmap",
  "content": "Orders by weekday and hour",
  "properties": {
    "queryName": "orderTimes",
    "xField": "hour_of_day",
    "yField": "weekday",
    "agg": "count"
  }
}
```

## Icon (`icon`)

One icon (optionally data-driven via ${column}) with optional caption, tooltip and click event. Use badge for a coloured status text, stat for an icon with a number.

Data context for ${column}: 1) queryName first row; 2) component.dataset + query first row; 3) selected row (listenTo).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback icon spec when icon is empty. |
| `icon` | string | `Info` | Icon spec: Lucide ('ShieldAlert'), react-icons ('FaShoppingCart'), FontAwesome class ('fas fa-shopping-cart') or kebab ('shopping-cart'); ${column}/${param.x} allowed (e.g. '${status_icon}'). Unknown = text 'Icon "x" is unknown' (or fallbackIcon). |
| `size` | number | `24` | String: size in px (default 24). |
| `color` | string | `var(--apb-text, #4a5058)` | CSS colour of icon and caption (createNew 'var(--apb-text, #4a5058)'; fallback '#4a5058'). |
| `clickEvent` | string |  | DOM event name dispatched on click (viewer), detail {componentId, data: the context row}. Empty = not clickable. |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query. Fallback path; prefer queryName. |
| `label` | string |  | Caption next to the icon; 't:key' and placeholders allowed. |
| `tooltip` | string |  | Hover text; 't:key' and placeholders allowed. |
| `fallbackIcon` | string |  | Icon used when the resolved spec is unknown. |
| `queryName` | string |  | Named page query whose first row is the placeholder context. |
| `query` | string |  | SQL of the widget's own query, run against component.dataset via POST /api/datasets/<id>/query. Placeholders: ${column} of the selected row (listenTo), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}, {{...}} (SQL-escaped). Only used when queryName is empty or names no existing page query. First row only. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (context when no query is set; also ${column} in own SQL). Empty = 'capiscoSelectedRow' (row last selected in any aggrid/table/list). |

**Events:** emits `<clickEvent> (detail {componentId, data})`; listens to `row-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- A click event only does something if some widget/script listens to that event name; the showModal action is the normal way to open dialogs.

Minimal example:

```json
{
  "id": "icon-1",
  "type": "icon",
  "properties": {
    "icon": "ShieldAlert",
    "size": "24",
    "color": "#c02f2f"
  }
}
```

## Image (`image`)

Shows one image from a URL template (customer logo, screenshot, chart PNG from an artifact) with fallback URL/text. Use iframe for whole external pages, document for downloadable attachments.

Context for ${column}: 1) queryName first row; 2) component.dataset + query first row; 3) selected row (listenTo).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback URL template when url is empty. |
| `url` | string |  | Image URL template: ${column}, ${param.x}, ${filter.x}, ${input.x}, {{...}} (e.g. 'https://cdn/x/${customer_id}.png'; data: URLs work). Empty in the viewer = placeholder with fallbackText (or nothing with hideWhenEmpty). |
| `alt` | string |  | Alt text and hover title; 't:key' and placeholders allowed. |
| `fit` | enum | `contain` | CSS object-fit inside the cell (default contain). |
| `radius` | string | `4px` | CSS border radius (default '4px'). |
| `fallbackText` | string | `Image not available` | Text in the placeholder when no image loads; 't:key' allowed. |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query. Fallback path; prefer queryName. |
| `fallbackUrl` | string |  | Second URL tried when url fails to load (placeholders allowed). |
| `backgroundColor` | string |  | Background of the image area (default transparent). |
| `hideWhenEmpty` | boolean | `false` | true or 'true' (panel writes a real boolean): render nothing in the viewer when the URL resolves to empty. |
| `showOriginal` | boolean | `false` | true or 'true': adds a 'View original size' disclosure with the image at natural size (scrollable, max 440 px high). |
| `queryName` | string |  | Named page query whose first row fills the placeholders. |
| `query` | string |  | SQL of the widget's own query, run against component.dataset via POST /api/datasets/<id>/query. Placeholders: ${column} of the selected row (listenTo), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}, {{...}} (SQL-escaped). Only used when queryName is empty or names no existing page query. First row only. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (context when no query is set). Empty = 'capiscoSelectedRow' (row last selected in any aggrid/table/list). |

**Events:** emits none; listens to `row-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- Unresolved placeholders resolve to empty text, so the URL may still load something wrong (e.g. '.../.png') - use hideWhenEmpty or a complete template.
- The image needs a cell height; it fills 100% of the cell.

Minimal example:

```json
{
  "id": "image-1",
  "type": "image",
  "properties": {
    "url": "https://cdn.example.internal/logo.png",
    "alt": "Logo"
  }
}
```

## Indicator list (`signallist`)

Lists the notes, indicators or reasons attached to ONE record (e.g. data quality notes, status reasons, open points vs. confirmed facts) with icon, source and category. Use two signallists with tone 'concern' (warning) and 'support' (positive) side by side, e.g. open issues next to completed checks; use recordsummary for scalar facts, timeline for dated events.

**Data:** a page query (property `queryName`), one row. Columns: ``, ``.

Row source as recordsummary: queryName first row, else selected row (listenTo).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Indicators` | Panel title shown in the header (default 'Indicators'). 't:<key>' is translated. Empty = no header. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). When set, the widget shows that query's FIRST row and ignores the selection. Empty = show the page's selected row (see listenTo). Preferred for detail pages driven by ${param.x}. |
| `listenTo` | string | `capiscoSelectedRow` | Only used when queryName is empty: the window variable holding the selected row. 'capiscoSelectedRow' = the row last selected in any aggrid/table/list on the page. Another name is looked up in window.appBuilderRecordSelections first, then window[name]. |
| `tone` | enum | `neutral` | A small coloured marker before the title and the colour of the row icons: concern = warning (amber), support = reassuring (green), neutral = no marker, muted icons. The tile itself stays neutral like the chart and grid tiles. |
| `signals` (required) | json-array | `[{"field":"indicators","icon":"info","source":"Source"}]` | JSON string: which row fields carry entries. Each field value may be a string, a string split by 'separator', an array of strings, or an array of objects {title, detail, source, category, icon}. Texts are shown verbatim (never as HTML). |
| `requiredQuery` | string |  | Optional named page query that must have returned a row before this widget shows anything (gate for dependent panels). |
| `requireUnique` | boolean | `false` | With queryName: show an 'ambiguous record' error when the query returns more than one row (or was truncated) instead of silently using the first. Real boolean (=== true). |
| `emptyText` | string |  | Text when there is no row. 't:' allowed. Default: 'Please select a row' (selection mode) or 'No data for the selected filters' (queryName mode). |
| `editorPreview` | enum |  | Editor only (never in the viewer): '' = bound record, 'sample' = synthetic values per configured field, 'long' = long texts, 'missing' = all null. For checking layout. |
| `maxVisible` | number | `0` | Entries shown before a 'Show all N entries' button (1-100). 0/empty = all. |
| `sourcePlacement` | enum | `row` | row = category and source as muted text at the end of each entry's detail line; footer = one 'Source: a · b' line at the bottom. |
| `translateContent` | boolean | `false` | true/'true': machine-translate entry titles and details into the viewer's language (for generated texts such as AI-generated summaries). |

**Events:** emits none; listens to `row-selected`, `appbuilder-record-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed (selection mode; also polls the variable every 250 ms)`, `named query updates (queryName mode)`.

**Pitfalls:**

- Empty/null fields produce no entry; if no binding yields an entry the panel says 'No entries provided by this source.'
- Objects inside an array value need 'title' or 'detail', otherwise they are dropped.
- HTML in the data is shown as text, not rendered.

Minimal example:

```json
{
  "id": "order-notes",
  "type": "signallist",
  "content": "Open points",
  "properties": {
    "queryName": "orderDetail",
    "signals": "[{\"field\":\"open_points\",\"separator\":\" | \"}]"
  }
}
```

## JSON viewer (`jsonviewer`)

Read-only, collapsible tree view of a JSON object - either a whole record or one column holding JSON text (request payload, model explanation). Use it for nested/unknown structures; for flat fields use keyvalue or contentviewtable, for long text/code use codeviewer.

properties.source: 'selection' (default) = selected row from row-selected detail.data / window[listenTo]; any other value = name of a named page query -> its first row; if that name is NOT a page query, fallback to component.dataset + properties.query (first row, limit 1, reloading on row-selected/filters/data changes). In edit mode without data a sample object is shown.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Widget header; 't:key' translated. |
| `source` | string | `selection` | 'selection' or the name of a page query (doubles as queryName). Empty -> 'selection'. |
| `field` | string |  | Column to display. Object values are shown directly; strings are JSON.parse'd; non-JSON text is shown as {field: text}; null/missing -> empty text. Empty = whole record. |
| `initialDepth` | number | `1` | Levels expanded initially (string). For objects/arrays the root is always open (values below 1 act as 1). |
| `maxDepth` | number | `6` | Deepest level that can be expanded (string, min 1, invalid -> 6). Deeper containers show only their size summary. |
| `dataLimit` | number | `100` | Max children shown per object/array (string; invalid/<=0 -> 100); '... n more entries hidden' note. |
| `rootLabel` | string | `root` | Label of the root node; empty -> 'root'. |
| `dataset` | string |  | Dataset id for the own query fallback (only when source is not 'selection' and not an existing page query). |
| `query` | string |  | Own SQL fallback (first row); placeholders resolved SQL-safe against window[listenTo]. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row. |
| `emptyText` | string |  | Text when nothing to show; 't:key' allowed. Fallback 'No data'. |

**Events:** emits none; listens to `row-selected (detail.data becomes the record in selection mode)`, `appbuilder-data-changed`, `appbuilder-filters-changed (own query path only)`.

**Pitfalls:**

- There is no queryName property: the page query is named in 'source'.
- dataset+query is used only when source is neither 'selection' nor an existing page query name - with source 'selection' they are ignored. The panel cannot set source to an arbitrary non-query name via the select; type it in the text input.
- Strings inside the JSON are shown quoted; no formatting of numbers/dates.

Minimal example:

```json
{
  "id": "jsonviewer-1",
  "type": "jsonviewer",
  "content": "Request payload",
  "properties": {
    "source": "selection",
    "field": "payload_json"
  }
}
```

## List (`list`)

Compact clickable list of records, one line per row built from title/subtitle/value templates, with an optional icon; clicking selects the row for other widgets. Can also show the entries of a mapping list without any query. Use it for side lists (related orders, alerts, mapping-list legends); use aggrid for sortable/filterable order lists with columns, keyvalue/contentviewtable for one record. With toneField + link it is an alert list: a severity stripe per row (critical/serious/warning/good) and a click that opens a page filtered by the row.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

1) properties.mappingListId -> active entries of that mapping list (wins over everything, no data source needed; row fields sourceValue, displayValue, textValue, iconName, iconColor); 2) properties.queryName -> named page query (reloading handled by the page data layer); 3) component.dataset + properties.query -> own POST /api/datasets/{id}/query with limit=dataLimit, placeholders resolved SQL-safe against window[listenTo]; reloads on row-selected from OTHER widgets (only if the resolved SQL changed), appbuilder-filters-changed, appbuilder-data-changed. Rows with columns 'iconName' (icon spec) and 'iconColor' show an icon.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Widget header; 't:key' translated. Empty = no header. |
| `mappingListId` | string |  | Id of a mapping list. Set = the list shows that list's active entries in editor order; queryName/dataset/query are ignored. Templates then use ${sourceValue}, ${displayValue}, ${textValue}. |
| `queryName` | string |  | Named page query (preferred data source). When it exists, dataset and query are ignored. |
| `query` | string |  | Own SQL (fallback, requires component.dataset). Placeholders ${field} (selected row from window[listenTo]), ${param.x}, ${filter.x}, ${input.x} and {{...}} are substituted with quotes doubled. |
| `titleTemplate` | string |  | Main line per row, resolved with resolveAll against the row: ${column}, ${param.x}, ${filter.x}, ${input.x}, ${user.*}, ${t:key}, {{...}}. Empty -> value of the row's first column. |
| `subtitleTemplate` | string |  | Second, smaller line per row (same placeholders). Empty = no subtitle. |
| `valueTemplate` | string |  | Right-aligned bold value per row (same placeholders), e.g. '${amount} ${currency}'. Empty = none. |
| `dataLimit` | number | `100` | Max rows shown, stored as string; invalid/<=0 -> 100. Also sent as the server limit for the own query. When more rows are delivered a 'Display limited' note appears. |
| `showDividers` | boolean | `true` | String flag; anything but 'false' draws divider lines between rows. |
| `dataset` | string |  | Dataset id (string) for the own query. |
| `emptyText` | string |  | Shown when there are no rows; 't:key' allowed. Fallback 'No entries'. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable whose row fills placeholders of the own SQL query. Does NOT change where the list writes its own selection (always window.capiscoSelectedRow). |
| `toneField` | string |  | Column with a status tone per row: critical, serious, warning, good (theme status colours, light and dark); anything else = neutral grey stripe. Empty = no stripe. |
| `link` | json-object |  | JSON string {pageId, params:{paramName: column}}: clicking a row (after setting the selection) opens that page with values of the row; a → is shown per row. Same format as recordsummary field links. |
| `wrap` | boolean |  | String flag: 'true' wraps title and subtitle (alert texts); default cuts them off with … in one line. |
| `layout` | string | `rows` | 'rows' (default) or 'chips': each row as a small pill side by side (title, subtitle after a dot), tinted by toneField. With link + link.requiredParams only rows that fill them are clickable (→), the others stay plain chips. valueTemplate and icons are not shown as chips. |

**Events:** emits `row-selected (detail.data = clicked row, detail.componentId = this widget's id); also sets window.capiscoSelectedRow, window.capiscoSelectedRows = [row], window.capiscoSelectedRowOwner`; listens to `row-selected (own query path, ignores its own events)`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- A non-empty mappingListId silently overrides queryName and query.
- Values are printed raw - no number/date formatting or mapping of codes; format in SQL if needed.
- Clicking a row overwrites window.capiscoSelectedRow and fires row-selected, so detail widgets listening to the selection will switch to this row (in edit mode clicks only highlight).
- In edit mode without data three sample rows are shown (not for a mapping list).
- Title/subtitle are single-line and truncated with ellipsis.
- toneField values are matched lower-case against critical / serious / warning / good - map your own severities in SQL (e.g. multiIf(severity >= 3, 'critical', 'warning')).

Minimal example:

```json
{
  "id": "list-1",
  "type": "list",
  "content": "Related orders",
  "properties": {
    "queryName": "relatedOrders",
    "titleTemplate": "${order_id}",
    "dataLimit": "100",
    "showDividers": "true"
  }
}
```

## Log view (`logview`)

Search, filter and read the LOG LINES of a telemetry source (ClickHouse with the OpenTelemetry tables, Loki, Elasticsearch ... through one provider): a SEARCH LINE with field:value tokens, -field:value exclusions and quoted text plus suggestions, facets with counts and share bars that write into the search line, log volume per severity with axes (drag to zoom the page's time range), a table with chosen columns, and a SIDE WINDOW per line with its fields (filter, leave out, show as column), the lines around it, its TRACE as a waterfall and actions that START WORKFLOWS. Follows the page's time range, live refresh and filters. Use traceview for traces, timeseries for metrics and rates.

**Data:** a page query (property `queryName`), many rows.

Only a named page query of the provider telemetry.logs whose param source names the telemetry source (dataset:<name> or connector:<target>); the widget adds view, q, include, exclude, from, to itself. The source is pinned: viewers cannot point the query elsewhere, and the source's tenant rule applies to every read.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Logs` | Widget title; 't:key' allowed. Empty = no title. |
| `queryName` (required) | string |  | Named page query of the provider telemetry.logs (param source = dataset:<name> or connector:<target>). |
| `facetFields` | string | `severity,service,host` | Fields with value counts in the facet panel, comma-separated: severity, service, host, attr.<key>, resource.<key>. Empty = no facet panel. |
| `defaultRange` | string | `-1h` | Range when the page has no time range of its own: -15m, -1h, -6h, -24h or -7d. |
| `limit` | number | `300` | Most lines loaded (up to 5000); the status says when more match. |
| `liveSeconds` | number | `5` | Live reload interval in seconds when the page has no time range of its own (at least 2). |
| `initialSearch` | string |  | Search the view starts with, in the search language, e.g. severity:ERROR "timed out"; ${param.x} allowed. |
| `initialFilters` | string |  | Filters the view starts with, as JSON field -> values, e.g. {"severity":["ERROR","WARN"]}; the user can remove them. |
| `traceId` | string |  | Only the lines of this trace, e.g. {{params.trace}}; the user can remove it. |
| `columns` | string |  | Extra columns of the table, comma-separated: attr.<key>, resource.<key> or host; viewers can add more from the side window. |
| `traceLink` | string |  | Page link for 'Open trace' with {trace_id}, e.g. /app/ops/trace?trace={trace_id}; empty = no link. |
| `traceQueryName` | string |  | Page query of telemetry.traces: the side window of a line shows its trace as a waterfall. Empty = no trace tab. |
| `lineActions` | string |  | JSON list of actions on an opened line: {label, workflow:{workflowName}} starts the workflow with the line as selectedRow, like a page button. |

**Pitfalls:**

- The page query must use the provider telemetry.logs; a SQL query does not work.
- Facet fields over masked attributes are refused by the server.
- On a page with 'Time range & filters' the widget follows the page and shows no range of its own; header filters apply only when their name (or field) is a telemetry field such as service or severity.
- Typed search runs on Enter, not on every key.

Minimal example:

```json
{
  "id": "logview",
  "type": "logview",
  "content": "Logs",
  "properties": {
    "queryName": "logs"
  }
}
```

## Map (geo) (`geomap`)

Leaflet map with layers (mapLayer). 'points' (default): circle markers at latitude/longitude (size by value, colour by category, popup per point), optionally a route (points joined in order, with an optional highlight for segments above a speed limit) with a focus point and distance-ring buttons. 'flows': arcs between two places - country codes (ISO2/ISO3/numeric, e.g. origin country -> delivery country) or four coordinate columns - width linear in the value, arrow heads, strongest 400 drawn. 'density': many lat/lon points as hexagons, re-binned in screen pixels on every zoom (zoom-aware), colour = rows or folded value per cell. 'shapes': polygons/lines/points from a column holding GeoJSON, validated and size-capped before drawing, fill by value or category. Background (basemap): bundled Natural Earth country outlines (no request leaves the app) or map tiles (tileUrl). For countries filled by value use choropleth; for the countries of one record countrycontext.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``, ``, ``, ``, ``, ``, ``.

One row per point. Rows with unparsable or out-of-range coordinates are skipped and counted in a notice. Popup appears only when labelField, valueField, colorField or detailField is set. Map fits all points (max zoom 12; a single point zooms to 10). Table twin lists order/label/lat/lon/value/category. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed. Every layer renders in the shared VizCard (title, subtitle, legend, table twin, notes, export menu; the Leaflet attribution and zoom buttons follow the theme) and read chart query column roles where a field is empty (flows: x = from, group = to, metric = value; density: x = latitude, group = longitude, metric = weight). Notices name what is not drawn: flows beyond the 400 cap, domestic flows (same place; listed in the table), unknown country codes, rows without ends, refused GeoJSON values by reason, points beyond 20,000 (thinned evenly).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Map` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Map'. createNew sets 'Map'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `mapLayer` | enum | `points` | The layer. Empty/unknown -> 'points'. createNew sets 'points'. The builder writes 'flows' for its type flowmap, 'density' for densitymap, 'points' for geomap. |
| `basemap` | enum |  | Background. '' = automatic: points -> tiles, other layers -> outline. 'outline' = bundled Natural Earth 1:50m country outlines (public domain), drawn by the app, no tile request at all (use on networks without internet access). 'tiles' = Leaflet tiles from tileUrl (empty -> public OSM). |
| `latField` (required) | string |  | Latitude column (points, density). Empty -> 'lat' (density: the chart answer's x column first). Strings are parsed (comma decimal allowed). |
| `lonField` (required) | string |  | Longitude column (points, density). Empty -> 'lon' (density: the chart answer's first group column first). |
| `valueField` | string |  | Optional numeric column. points: circle radius (4..14 px, sqrt scale); flows: arc width (linear from zero, empty -> rows); density: weight per point (empty -> rows); shapes: fill on the value scale. Chart query: empty -> first metric (flows/density). |
| `labelField` | string |  | Optional caption column: points popup; shapes tooltip, table and click x. |
| `colorField` | string |  | Optional category column for the colour (points: 8 most frequent, rest grey 'Other'; flows: per category, also splits the pairs; shapes: when no valueField). |
| `tileUrl` | string |  | Leaflet tile URL template with {z}/{x}/{y}, used with basemap tiles (and by points with basemap ''). Empty -> public OpenStreetMap tiles (https://tile.openstreetmap.org/{z}/{x}/{y}.png). Attribution text is always the OSM one. |
| `height` | number |  | Fixed height in px (string, parseInt). Empty/invalid -> fills the container. |
| `dataLimit` | number | `2000` | Stored as string (createNew '2000'), parseInt, min 1. Limit of the own query AND a drawing limit: above it points are thinned evenly (every n-th) with a notice; with orderField the OLDEST points are cut instead (a route is never thinned). Also applies to named page query rows. |
| `pointClick` | enum |  | Click emits appbuilder-chart-point (detail v1, same contract as the chart widget): '' nothing; 'drill' rows behind the mark (chart page query); 'select' also announceSelection(row + groups); 'param' also writes point.x into pointParam. points: x = raw latitude, groups {lonField: lon, labelField: caption}. flows: x = raw from value, groups {toField: to} (coordinate flows: x = from latitude, groups {fromLonField, toLatField, toLonField}). density: a cell with one place sends x = latitude, groups {lonField}; a cell with several places zooms in instead. shapes: x = raw labelField value (row index without labelField), groups {}. Arcs, cells and shapes are keyboard-focusable (Enter/Space = click). 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `orderField` | string |  | Route mode: points are sorted by this column as TEXT (localeCompare) and joined by segments with direction arrows; sequence numbers are drawn on markers when <= 60 points. |
| `focusField` | string |  | Column whose truthy value (true, 1, '1', 'true') marks the focus point (highlighted, largest). The distance rings are centred on the focus point, otherwise on the last route point. |
| `speedField` | string |  | Speed per point (for the segment arriving at it), in any unit. Only used with orderField and speedLimit: segments above the limit are highlighted and dashed, and the summary (showSummary) counts them. |
| `speedLimit` | number |  | Optional speed limit in the unit of speedField (string, parsed). Empty or invalid -> no segment is highlighted. |
| `segmentLabelField` | string |  | Text of the segment ending at this point: sticky tooltip on the line, and a popup line. |
| `detailField` | string |  | Extra text line in the popup. |
| `accuracyField` | string |  | Position uncertainty in km per point (e.g. GPS accuracy); > 0 draws a faint dashed circle so coarse locations do not look precise. |
| `radiusOptions` | string |  | Comma list of km steps, e.g. '5,20,50'. Shows distance-ring buttons + 'no radius' on the map (only when a centre exists: focus point or route). The summary (showSummary) counts the other points within the ring. |
| `radiusDefault` | number |  | Initial radius in km. Empty -> first radiusOptions step. Set alone (without radiusOptions) it draws a fixed radius without buttons. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `exportMenu` | boolean | `true` | Every layer, points included. String; ON unless 'false': PNG of the map (the app's own SVG layers + outline background; tiles and the HTML sequence numbers of a route are left out), CSV and Excel of the table twin. |
| `colorScheme` | enum | `stable` | flows/shapes with colorField: 'stable' = same colour per category value on every chart of the page; 'position' = by sorted position. |
| `fromField` | string |  | flows: origin country code column (ISO2, ISO3 or numeric). Empty -> the chart answer's x column. |
| `toField` | string |  | flows: destination country code column. Empty -> the chart answer's first group column. |
| `fromLatField` | string |  | flows: origin latitude column. When all four coordinate fields are set the ends come from coordinates instead of country codes. |
| `fromLonField` | string |  | flows: origin longitude column. When all four coordinate fields are set the ends come from coordinates instead of country codes. |
| `toLatField` | string |  | flows: destination latitude column. When all four coordinate fields are set the ends come from coordinates instead of country codes. |
| `toLonField` | string |  | flows: destination longitude column. When all four coordinate fields are set the ends come from coordinates instead of country codes. |
| `geoField` | string |  | shapes: column with GeoJSON (text or JSON object): Point, MultiPoint, LineString, MultiLineString, Polygon, MultiPolygon, GeometryCollection (flat), Feature or FeatureCollection. Refused and counted per reason in a notice: not JSON, other types, coordinates missing/out of range (lon -180..180, lat -90..90), unclosed polygon rings, more than 200,000 characters or 20,000 points per value, more than 1,000 shapes or 100,000 points in total. Only the geometry is used; GeoJSON properties are dropped. |
| `agg` | enum | `sum` | flows: how rows of the same pair fold; density: how valueField folds per cell (without valueField a cell counts rows). |
| `valueFormat` | string |  | flows/density/shapes: number format of the values (integer, decimal:N, percent, compact, currency:CCC[:N] ...). Empty = chart query column format, else plain (density without valueField: integer). |
| `binSize` | number | `22` | density: hexagon width on screen in px (8..80), stored as string. Cells are re-binned on every zoom. |
| `colorSteps` | number | `5` | density/shapes: 3..9 colour classes of the single-hue value scale (legend shows the class edges). |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType 'geomap' \| 'flowmap' \| 'densitymap' \| 'shapemap' }`; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty latField/lonField fall back to columns 'lat'/'lon' - fine if the SQL uses those aliases.
- orderField is sorted as TEXT: use ISO timestamps or zero-padded numbers ('10' sorts before '9').
- speedField/segmentLabelField belong to the point at the END of a segment; the first point's values are unused for lines.
- dataLimit is also a drawing limit for named page queries (thinning or, with orderField, dropping the oldest points).
- createNew sets tileUrl '' = public OSM tiles; on networks without internet access tiles stay blank unless an internal tileUrl is set.
- The points layer has no country mode: rows need numeric lat/lon. Country codes belong to mapLayer 'flows' (two codes) or to choropleth (one code per country).
- Leaflet popups (points) only appear when labelField, valueField, colorField or detailField is set; pointClick adds the point event on top of the popup.
- basemap '' keeps public OSM tiles for the points layer; set basemap 'outline' (or an internal tileUrl) where the browser must not reach other hosts.
- flows draw long arcs the direct way across the map (no antimeridian wrap): Japan -> USA crosses Europe.
- density click with intent drill only sends a point for a single-place cell; a dense cell zooms in first.

Minimal example:

```json
{
  "id": "geomap-1",
  "type": "geomap",
  "content": "Delivery stops",
  "properties": {
    "queryName": "deliveryStops",
    "latField": "lat",
    "lonField": "lon",
    "labelField": "stop_name"
  }
}
```

## Object fields (`objectfields`)

The record fields of one ontology object (fields stored by Capisco, defined on the type in the ontology editor): shown by kind, edited in place and saved through the type's save workflow, with the history of changes.

Reads /api/ontology/runtime/objects/{type}/{id}/fields; only fields open to the reader are shown.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Fields` | Title (plain text). |
| `objectType` (required) | string |  | Key of the object type in the workspace's ontology, e.g. 'ticket'. |
| `objectId` (required) | string | `${param.id}` | Id (key) of the object; usually a page parameter such as ${param.id}. |
| `workspace` | string |  | Workspace key; empty = the workspace the page is opened in. |

**Pitfalls:**

- Editing needs a save workflow on the type (ontology editor > Record fields > Saved by workflow) with a 'Set object fields' node.
- Fields shown only to builders stay hidden for other readers.

Minimal example:

```json
{
  "id": "fields",
  "type": "objectfields",
  "content": "Fields",
  "properties": {
    "objectType": "ticket",
    "objectId": "${param.id}"
  }
}
```

## Parallel coordinates (`parcoords`)

Parallel coordinates: each row is a polyline across several numeric axes, each axis normalised to its own range (e.g. price, quantity, delivery days, order count per customer). Use it to spot multi-dimensional patterns/outliers; scatter for two dimensions, radar for a few series profiles.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Rows with a non-numeric value in ANY axis are skipped (counted). Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Parallel coordinates` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Parallel coordinates'. createNew sets 'Parallel coordinates'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `valueFields` (required) | string |  | Comma list of numeric columns (axis order). Empty -> sample columns 'value,amount,age_days,count'. |
| `dataLimit` | number | `1000` | Stored as string (e.g. '1000'), parsed with parseInt; unparsable -> 1000. Also the line limit on named-query rows: first N valid rows in data order, with a notice. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `colorField` | string | `group` | Category column for colours. NOT set by createNew: when the key is absent the code uses 'group'; set it to '' explicitly for single-hue lines. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- colorField missing from the JSON defaults to column 'group'; if that column does not exist every line gets category '-' (one colour, legend '-'). Set colorField: '' for no grouping.
- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. valueFields -> 'value,amount,age_days,count'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Axes are independently normalised: heights are not comparable between axes, only line patterns are.

Minimal example:

```json
{
  "id": "parcoords-1",
  "type": "parcoords",
  "content": "Order profiles",
  "properties": {
    "queryName": "orderList",
    "valueFields": "price,quantity,delivery_days,orders_24h",
    "colorField": ""
  }
}
```

## Pivot table (`pivot`)

Cross table aggregated in the database: wraps a source SQL as sub-query and runs GROUP BY over row and column dimensions with sum/avg/count/... measures, then shows subtotals, row/column totals, optional heat colouring, CSV download. Use it for counts/sums per category (orders per status and country); use aggrid/table to list raw rows.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

Source SQL: 1) properties.queryName -> the SQL and dataset of that named page query (provider-type queries are not supported); 2) component.dataset + properties.query. Placeholders in the source SQL are resolved SQL-safe against window.capiscoSelectedRow (listenTo is not read). The widget sends SELECT dims, AGG(...) FROM (source) GROUP BY dims ORDER BY dims LIMIT limit to POST /api/datasets/{id}/query. Reloads on row-selected, appbuilder-filters-changed, appbuilder-data-changed. Edit mode shows sample data and does not query.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Pivot` | Title; 't:key' translated; empty -> 'Pivot'. The dimensions and group count form the automatic summary (see showSummary). |
| `rows` | string |  | Row dimensions: comma-separated column names, or a JSON array string. Each must match ^[A-Za-z_][A-Za-z0-9_]*$ (else error 'Invalid field name'). Two or more give grouped rows with subtotals. Empty = one total row. |
| `cols` | string |  | Column dimensions, same format as rows. Each distinct value combination becomes a column group. Empty = one value column per measure. |
| `measures` (required) | json-array | `[]` | JSON string array of measures. At least one valid measure is required, otherwise 'No measure configured'. Entries with missing field or unknown agg are dropped. |
| `limit` | number | `5000` | LIMIT of the aggregation SQL (string, default '5000'). When the result reaches the limit a 'Display limited' note is shown. |
| `showSubtotals` | boolean | `true` | String flag; anything but 'false' is on. Subtotal rows per group of the first n-1 row dimensions (only with 2+ row dimensions). |
| `showRowTotals` | boolean | `true` | String flag; anything but 'false' is on. Adds a 'Total' column group. |
| `showColumnTotals` | boolean | `true` | String flag; anything but 'false' is on. Adds a sticky 'Total' footer row. |
| `heat` | boolean | `false` | String flag; only 'true' is on. Colours data cells by \|value\| / max per measure (one hue). |
| `queryName` | string |  | Named page query whose SQL is used as the sub-query (preferred). When set, dataset/query are hidden in the panel. |
| `dataset` | string |  | Dataset id for the own source SQL. |
| `query` | string |  | Own source SQL (fallback), e.g. 'SELECT status, customer_country, amount, order_id FROM orders'. A trailing ';' is stripped; trailing line comments are safe. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |

**Events:** emits none; listens to `row-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- Dimension and measure names are double-quoted in the generated SQL, so they must match the source column names exactly (case-sensitive); expressions like 'lower(status)' are rejected - alias them in the source SQL.
- avg subtotals/totals are the mean of the group values, not the weighted overall mean.
- A named page query of kind 'provider' cannot be pivoted (shows 'No data source configured').
- Placeholders always use window.capiscoSelectedRow; there is no listenTo.
- Every row-selected/filter/data event triggers a full re-query (forced).

Minimal example:

```json
{
  "id": "pivot-1",
  "type": "pivot",
  "content": "Orders per status",
  "properties": {
    "queryName": "orderList",
    "rows": "status",
    "cols": "",
    "measures": "[{\"field\": \"order_id\", \"agg\": \"count\", \"label\": \"Orders\", \"format\": \"integer\"}]",
    "limit": "5000"
  }
}
```

## Query monitor (`querymonitor`)

Diagnostic table of all named page queries of the page: status, duration (coloured by thresholds), queue time, trace id, row count, run count, error, and a re-run button. For page authors/admins while tuning a page; not for end users.

Reads the page query store directly (layout.queries).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Query monitor` | Title (plain text); empty = 'Query-Monitor'. |
| `slowThresholdMs` | number | `1000` | Real number: duration (ms) from which the time is shown amber (default 1000). |
| `verySlowThresholdMs` | number | `3000` | Real number: duration (ms) from which the time is shown red (default 3000). |

**Pitfalls:**

- Visible to everyone unless restricted (e.g. visibleRoles 'ADMIN').

Minimal example:

```json
{
  "id": "qm",
  "type": "querymonitor",
  "content": "Query monitor",
  "properties": {
    "slowThresholdMs": 1000,
    "verySlowThresholdMs": 3000
  }
}
```

## Record milestones (`recordtimeline`)

Shows the date milestones of ONE record (created, assigned, closed, follow-up) on a small horizontal line. Use timeline for MANY event rows (status history), statetimeline for state durations.

**Data:** a page query (property `queryName`), one row. Columns: ``.

Row source as recordsummary.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Milestones` | Panel title shown in the header (default 'Milestones'). 't:<key>' is translated. Empty = no header. |
| `timelineStyle` | enum | `outline` | Look: 'outline' (createNew default) = house typeface, neutral line, recorded = accent disc with a tick, planned = dashed ring; missing = the workbench presentation as before. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). When set, the widget shows that query's FIRST row and ignores the selection. Empty = show the page's selected row (see listenTo). Preferred for detail pages driven by ${param.x}. |
| `listenTo` | string | `capiscoSelectedRow` | Only used when queryName is empty: the window variable holding the selected row. 'capiscoSelectedRow' = the row last selected in any aggrid/table/list on the page. Another name is looked up in window.appBuilderRecordSelections first, then window[name]. |
| `milestones` (required) | json-array | `[{"field":"created","label":"Created"},{"field":"updated","label":"Last edited"},{"field":"due","label":"Follow-up","planned":true}]` | JSON string: date columns of the ONE record shown as an ordered milestone line (sorted by time; empty dates are skipped). |
| `requiredQuery` | string |  | Optional named page query that must have returned a row before this widget shows anything (gate for dependent panels). |
| `requireUnique` | boolean | `false` | With queryName: show an 'ambiguous record' error when the query returns more than one row (or was truncated) instead of silently using the first. Real boolean (=== true). |
| `emptyText` | string |  | Text when there is no row. 't:' allowed. Default: 'Please select a row' (selection mode) or 'No data for the selected filters' (queryName mode). |
| `editorPreview` | enum |  | Editor only (never in the viewer): '' = bound record, 'sample' = synthetic values per configured field, 'long' = long texts, 'missing' = all null. For checking layout. |
| `timeZone` | string |  | IANA display zone (e.g. 'Europe/Paris'); empty = browser. An invalid zone shows a configuration error. Local timestamps without offset are interpreted in this zone. |
| `density` | enum | `standard` | compact = tighter panel. |

**Events:** emits none; listens to `row-selected`, `appbuilder-record-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed (selection mode; also polls the variable every 250 ms)`, `named query updates (queryName mode)`.

**Pitfalls:**

- If none of the configured dates has a value the panel shows the empty text.
- More than 12 milestones -> configuration error.

Minimal example:

```json
{
  "id": "order-milestones",
  "type": "recordtimeline",
  "content": "Milestones",
  "properties": {
    "queryName": "orderDetail",
    "milestones": "[{\"field\":\"created_at\",\"label\":\"Created\"},{\"field\":\"updated_at\",\"label\":\"Last edited\"}]"
  }
}
```

## Record summary (`recordsummary`)

Shows ONE record as labelled, formatted values (record header strip, detail panel, side facts). Use it for any 'facts about the selected/loaded record' panel; use keyvalue for an unformatted field dump, aggrid for many rows, signallist for free-text hints.

**Data:** a page query (property `queryName`), one row. Columns: ``, ``.

Row source: 1) queryName -> first row of that page query; 2) otherwise the selected row (listenTo, default window.capiscoSelectedRow). In edit mode without data a sample row {id, amount, progress_pct, status} is shown.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Selected record` | Panel title shown in the header (default 'Selected record'). 't:<key>' is translated. Empty = no header. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). When set, the widget shows that query's FIRST row and ignores the selection. Empty = show the page's selected row (see listenTo). Preferred for detail pages driven by ${param.x}. |
| `listenTo` | string | `capiscoSelectedRow` | Only used when queryName is empty: the window variable holding the selected row. 'capiscoSelectedRow' = the row last selected in any aggrid/table/list on the page. Another name is looked up in window.appBuilderRecordSelections first, then window[name]. |
| `variant` | enum | `grid` | grid = labelled values in responsive columns (default); strip = one horizontal header strip (record header, use field.width); rows = label/value rows (narrow side panels); steps = values as a horizontal step sequence. |
| `fields` (required) | json-array | `[{"field":"id","label":"Record"},{"field":"amount","label":"Amount","type":"number","emphasis":true},{"field":"progress_pct","label":"Progress %","type":"number","scaleMax":100}]` | JSON string: the fields to show, in order. Invalid JSON, more than 24 entries, an entry without 'field' or an unknown formatProfileId -> configuration error instead of the record. |
| `requiredQuery` | string |  | Optional named page query that must have returned a row before this widget shows anything (gate for dependent panels). |
| `requireUnique` | boolean | `false` | With queryName: show an 'ambiguous record' error when the query returns more than one row (or was truncated) instead of silently using the first. Real boolean (=== true). |
| `emptyText` | string |  | Text when there is no row. 't:' allowed. Default: 'Please select a row' (selection mode) or 'No data for the selected filters' (queryName mode). |
| `editorPreview` | enum |  | Editor only (never in the viewer): '' = bound record, 'sample' = synthetic values per configured field, 'long' = long texts, 'missing' = all null. For checking layout. |
| `hideEmpty` | boolean | `false` | Real boolean (=== true): hide fields whose value is null/empty instead of showing '—'. |
| `density` | enum | `standard` | compact = tighter panel and gaps. |
| `maxColumns` | enum |  | variant grid only: upper bound of columns ('' = automatic by minFieldWidth). |
| `minFieldWidth` | number |  | Minimum width of one field in px (100-400, default 120). Controls how many grid columns fit. |
| `timeZone` | string |  | IANA zone for ALL timestamp fields (e.g. 'Europe/Paris'); overrides field.timeZone. Empty = browser zone. Values without offset (JDBC local 'YYYY-MM-DD HH:mm:ss') are shown as wall clock, never shifted. |
| `sourceNotice` | string |  | Small provenance note under the fields ('t:' allowed). |
| `sourceNoticePresentation` | enum |  | '' = notice visible; 'details' = behind a disclosure. |
| `translateContent` | boolean | `false` | true/'true': also machine-translate sourceNotice into the viewer's language. |

**Events:** emits none; listens to `row-selected`, `appbuilder-record-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed (selection mode; also polls the variable every 250 ms)`, `named query updates (queryName mode)`.

**Pitfalls:**

- fields is a JSON STRING (stringified array), not an array - an array object also parses, but the editor writes strings.
- type 'number' defaults to 0 decimals: 12.5 shows as 13 unless decimals is set.
- hideEmpty and requireUnique must be real booleans (true); the string 'true' is ignored.
- With queryName set, listenTo is ignored entirely - the widget does not follow row clicks unless the query itself uses ${field} placeholders of the selection.
- link only builds INTERNAL page links (/appbuilder/<pageId>/view?...); external URLs are not supported here (use aggrid linkColumns or iframe).
- A formatProfileId that the page presentation does not define turns the whole widget into a configuration error.

Minimal example:

```json
{
  "id": "order-header",
  "type": "recordsummary",
  "content": "Order",
  "properties": {
    "queryName": "orderDetail",
    "fields": "[{\"field\":\"order_id\",\"label\":\"Order\"},{\"field\":\"status\",\"label\":\"Status\"}]"
  }
}
```

## Reference comparison (`referencecomparison`)

Compares a value of ONE record with a reference (e.g. average, target or previous period) and hides the comparison when the reference rests on too few values. Use recordsummary when no minimum-basis rule is needed.

**Data:** a page query (property `queryName`), one row. Columns: ``, ``.

Row source as recordsummary.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `t:referenceComparison.comparison` | Panel title shown in the header (default 't:referenceComparison.comparison'). 't:<key>' is translated. Empty = no header. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). When set, the widget shows that query's FIRST row and ignores the selection. Empty = show the page's selected row (see listenTo). Preferred for detail pages driven by ${param.x}. |
| `countField` | string | `reference_count` | Column with the size of the reference group (integer). |
| `minimumCount` | number | `5` | Smallest reference group size that is shown (string or number; default 5). Below it the insufficientText is shown. |
| `fields` | json-array | `[]` | JSON string, same structure as recordsummary.fields - the compared values (rendered as a compact strip). |
| `listenTo` | string |  | Only used when queryName is empty: the window variable holding the selected row. 'capiscoSelectedRow' = the row last selected in any aggrid/table/list on the page. Another name is looked up in window.appBuilderRecordSelections first, then window[name]. |
| `requiredQuery` | string |  | Optional named page query that must have returned a row before this widget shows anything (gate for dependent panels). |
| `requireUnique` | boolean | `false` | With queryName: show an 'ambiguous record' error when the query returns more than one row (or was truncated) instead of silently using the first. Real boolean (=== true). |
| `emptyText` | string |  | Text when there is no row. 't:' allowed. Default: 'Please select a row' (selection mode) or 'No data for the selected filters' (queryName mode). |
| `editorPreview` | enum |  | Editor only (never in the viewer): '' = bound record, 'sample' = synthetic values per configured field, 'long' = long texts, 'missing' = all null. For checking layout. |
| `maximumCount` | number | `500` | Largest accepted reference count (default 500); larger counts count as invalid. |
| `requiredValueFields` | json-array |  | JSON string array of column names that must all be numeric, e.g. '["current_value","reference_value"]'; otherwise insufficientText. |
| `insufficientText` | string |  | Shown when the basis is too small/invalid ('t:' allowed); default 'no comparison' text. |
| `sourceNotice` | string |  | Provenance line under the comparison ('t:' allowed). |

**Events:** emits none; listens to `row-selected`, `appbuilder-record-selected`, `appbuilder-filters-changed`, `appbuilder-data-changed (selection mode; also polls the variable every 250 ms)`, `named query updates (queryName mode)`.

**Pitfalls:**

- countField must be an integer between minimumCount and maximumCount, otherwise only insufficientText is shown.
- variant/density are forced (strip, compact).

Minimal example:

```json
{
  "id": "value-vs-ref",
  "type": "referencecomparison",
  "content": "Compared with the average",
  "properties": {
    "queryName": "orderDetail",
    "countField": "reference_count",
    "minimumCount": "5",
    "fields": "[{\"field\":\"current_value\",\"label\":\"This order\",\"type\":\"number\",\"decimals\":2},{\"field\":\"reference_value\",\"label\":\"Average\",\"type\":\"number\",\"decimals\":2}]"
  }
}
```

## ROC curve (`roc`)

ROC curve of a binary score: either computed from raw rows (labelField + scoreField, optional comparison score, AUC and Youden optimum) or drawn from pre-computed FPR/TPR points; curveMode 'observed' draws only source-provided points (no AUC). Use confusion for the 2x2 counts at one threshold.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``, ``, ``, ``.

Modes: legacy (default) a) fprField+tprField set -> pre-computed points (raw fields ignored); b) else labelField+scoreField -> TPR/FPR computed (AUC at full resolution, curve thinned to maxPoints). curveMode='observed' -> only fprField/tprField points, invalid rates (outside [0,1]) block the chart, no AUC/endpoints/thinning. Paths: 1) queryName 2) dataset+query (resolveAllSql: {{...}} and ${...}; listenTo row). Own query reloads on row-selected (if SQL changed), appbuilder-filters-changed, appbuilder-data-changed. No 'no data source' error: unconfigured shows the 'Fields missing' empty text. Edit mode without rows (legacy only) shows sample data. Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `ROC curve` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'ROC curve'. createNew sets 'ROC curve'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `labelField` | string |  | Raw mode: label column. Rows with null label or non-numeric score are skipped. |
| `scoreField` | string |  | Raw mode: score column (higher = more positive). |
| `positiveValue` | string | `1` | Label value counted as positive (createNew '1'). Matches by string equality, boolean true with 'true', or numeric equality ('1.0' = '1'). Empty -> '1'. |
| `maxPoints` | number | `200` | Drawn curve points (string, createNew '200', min 2). AUC is computed before thinning. Ignored in observed mode. |
| `dataLimit` | number | `20000` | Row limit of the own query (string, createNew '20000'). A notice appears when the row count reaches it. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `compareScoreField` | string |  | Raw mode: second score for a comparison curve (own AUC in legend). |
| `fprField` | string |  | FPR column. With tprField it takes precedence over raw mode; required in observed mode. |
| `tprField` | string |  | TPR column (see fprField). |
| `thresholdField` | string |  | Threshold column for pre-computed/observed points (tooltip, table; observed: 'Native cut' tooltip line). |
| `seriesLabel` | string |  | Name of the main curve; t:key allowed. Empty -> scoreField (raw) or 'Curve'. Observed mode: label of the single series. |
| `compareLabel` | string |  | Name of the comparison curve; t:key allowed. Empty -> compareScoreField. |
| `curveMode` | enum | `legacy` | 'observed' = draw only source points (no AUC, no optimum, no interpolation); anything else = legacy behaviour. |
| `seriesField` | string |  | Observed mode: one curve per value (sorted alphabetically). |
| `pointOrderField` | string |  | Observed mode: numeric tie order at equal FPR; otherwise ascending TPR. |
| `pointGeometry` | enum | `points` | Observed mode: points only, or step connectors (horizontal-then-vertical / vertical-then-horizontal). |
| `xScale` | enum | `linear` | Observed mode FPR axis. 'log' omits FPR=0 points from the drawing (kept in the table). |
| `fprMin` | number | `0 (log: 0.0001)` | Observed mode display range minimum (string). Must satisfy 0 <= min < max <= 1, log min > 0, else an error is shown. |
| `fprMax` | number | `1` | Observed mode display range maximum (string). |
| `fprTicks` | string |  | Observed mode only: tick rates of the FPR axis, comma separated fractions in [0,1] (e.g. '0.001,0.003,0.005,0.01,0.02,0.03' for 0.1-3% on a log axis). Ticks outside fprMin..fprMax (and 0 on a log axis) are dropped; empty -> decades (log) or quarters of the range (linear). Tick labels carry only the decimals they need (0.1%, 3%). |
| `fprAxisLabel` | string | `FPR` | Observed mode x-axis title; t:key allowed. |
| `tprAxisLabel` | string | `TPR` | Observed mode y-axis title; t:key allowed. |
| `tooltipFields` | json-array |  | Observed mode: JSON array as STRING of extra source fields for tooltip and table. Invalid JSON -> none. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- fprField+tprField take precedence: if both are set, labelField/scoreField are ignored.
- Raw mode needs both classes; with only positives or only negatives the chart shows 'ROC cannot be computed'.
- Raw mode computes in the browser over at most dataLimit rows; a sample that hits the limit is noted but not representative.
- Observed mode rejects rates outside [0,1] (e.g. percentages 0..100) with a visible error - divide by 100 in SQL.
- positiveValue is compared as text/number; 'Y'/'CHURNED' style labels work only if positiveValue matches exactly.

Minimal example:

```json
{
  "id": "roc-1",
  "type": "roc",
  "content": "ROC of the model score",
  "properties": {
    "queryName": "labelledScores",
    "labelField": "is_churned",
    "scoreField": "score",
    "positiveValue": "1"
  }
}
```

## Scatter plot (`scatter`)

Scatter plot of two numeric columns (one point per row), optional colour groups, point size and linear trend line with R². Use scatter for relationships between two measures (e.g. price vs quantity); parcoords for more than two dimensions, histogram/boxplot for one measure's distribution.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Rows without two numeric values are skipped. Nearest-point tooltip. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Scatter plot` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Scatter plot'. createNew sets 'Scatter plot'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `xField` (required) | string |  | Numeric x column. Empty -> 'amount' (sample column). |
| `yField` (required) | string |  | Numeric y column. Empty -> 'value' (sample column). |
| `seriesField` | string |  | Group column; 8 most frequent groups coloured (alphabetical slots), rest grey 'Other'. |
| `sizeField` | string |  | Numeric column for point size (4..12 px); the summary (showSummary) names the mapping. |
| `dataLimit` | number | `2000` | Stored as string (e.g. '2000'), parsed with parseInt; unparsable -> 2000. Also a drawing limit (named page queries too): above it points are thinned evenly with a notice. |
| `showTrend` | boolean | `false` | String 'true' draws a least-squares line (needs >= 3 points) and puts R² in the summary (showSummary). createNew 'false'. |
| `colorMap` | json-object |  | Optional JSON object: seriesField value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Scrap":"critical","Good":"good"}. Values without an entry keep their palette slot; the bundled 'Other' stays grey. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. xField -> 'amount', yField -> 'value'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- showTrend must be the string 'true'.
- dataLimit also thins named-query data in the drawing (every n-th point), so dense clusters may look sparser than they are.

Minimal example:

```json
{
  "id": "scatter-1",
  "type": "scatter",
  "content": "Amount vs item count",
  "properties": {
    "queryName": "orderList",
    "xField": "amount",
    "yField": "item_count"
  }
}
```

## Service targets (`servicetargets`)

The service target clocks of one ontology object (first response, resolution, ...): state, due time and working time left, breaches and pauses, with their history. Clocks are started, paused and met by workflows with the node 'Service targets'.

Reads /api/ontology/runtime/objects/{type}/{id}/targets; the object must be visible to the reader.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Service targets` | Title (plain text). |
| `objectType` (required) | string |  | Key of the object type in the workspace's ontology, e.g. 'ticket'. |
| `objectId` (required) | string | `${param.id}` | Id (key) of the object; usually a page parameter such as ${param.id}. |
| `workspace` | string |  | Workspace key; empty = the workspace the page is opened in. |

**Pitfalls:**

- Shows nothing until a workflow started a policy on the object.
- Policies are kept in the workspace settings (Content > Service targets).

Minimal example:

```json
{
  "id": "targets",
  "type": "servicetargets",
  "content": "Service targets",
  "properties": {
    "objectType": "ticket",
    "objectId": "${param.id}"
  }
}
```

## Status timeline (`statetimeline`)

Grafana-style state timeline: one horizontal track per entity (e.g. order_id) with coloured segments per status over time, built from status-change rows; with display 'events' a swimlane event timeline instead: one dot per row on its track (e.g. one lane per machine, a dot per maintenance event coloured by outcome), flags with text for changes, a dot can open a page. Use statetimeline to compare status durations or the event history of several tracks; timeline/recordtimeline for an event list of one record, chart for counts over time.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

One row per status CHANGE. A segment ends at the next different status of the same track; the last segment of every track runs to the latest time across all rows. Rows with unparsable time are skipped (counted). Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `State timeline` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'State timeline'. createNew sets 'State timeline'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `entityField` (required) | string |  | Track column. Empty -> 'ticket_id'. |
| `stateField` (required) | string |  | Status column. Empty -> 'status'. |
| `timeField` (required) | string |  | Status start time column. Empty -> 'timestamp'. |
| `maxTracks` | number | `20` | Track limit (string, createNew '20'); the first tracks in data order are kept, with a notice. |
| `dataLimit` | number | `20000` | Stored as string (e.g. '20000'), parsed with parseInt; unparsable -> 20000. Own query row limit only. |
| `colorField` | string |  | Optional numeric column: colours segments and event dots on a sequential scale from the smallest to the largest value (no value = grey); the legend shows min/mid/max and stateColors no longer applies. A value change within one state starts a new segment; the table gets a value column. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `display` | enum |  | segments (default) = every row is a state CHANGE and draws a segment until the next change; events = every row is one event, drawn as a dot on its track coloured by stateField. |
| `markerField` | string |  | events only: column with a flag text; a non-empty value draws a flag above that dot (e.g. 'Safari -> Chrome', 'iOS 18.7 -> 26.6.1'). Empty = no flags. |
| `detailField` | string |  | events only: column added to the dot's tooltip and to the table twin. |
| `stateColors` | json-object |  | JSON string: state value -> colour. Status tokens good / warning / serious / critical use the theme's reserved status colours (light and dark); any other value is used as CSS colour. States not listed keep the categorical palette (order of first appearance). Works in both displays. |
| `link` | json-object |  | JSON string {pageId, params:{paramName: column}} - clicking a dot (events display) or a segment (segments display) opens that page with values of its row (same format as recordsummary field links). |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. entityField -> 'ticket_id', stateField -> 'status', timeField -> 'timestamp'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Open states run to the latest timestamp in the data, not to 'now'.
- maxTracks keeps the first tracks in row order - ORDER BY the most relevant entities first.
- More than 8 distinct states reuse palette colours (no 'Other' bundling).
- display 'events' needs one row per EVENT (not per change) - sort is done by the widget; keep the query bounded (e.g. last 200 events) because every row is drawn.
- stateColors keys must match the state VALUES exactly (case-sensitive), e.g. {"failed":"critical","ok":"good"}.
- Time axis, summary range and segment table use one unit chosen from the span (viewer's local time): < 2 min HH:mm:ss; < 1 day HH:mm, switching to HH:mm:ss when the tick step is under 10 min or two ticks would read the same; 1-3 days date + time; > 3 days date. A tick label equal to its left neighbour is not drawn.

Minimal example:

```json
{
  "id": "statetimeline-1",
  "type": "statetimeline",
  "content": "Order status history",
  "properties": {
    "queryName": "orderStatusHistory",
    "entityField": "order_id",
    "stateField": "status",
    "timeField": "changed_at"
  }
}
```

## Telemetry value (`telemetrystat`)

ONE NUMBER of a telemetry page query over the page's time range, with its trend as a sparkline and a threshold colour: e.g. requests per second (per_second, mean), share of failed calls (errors/calls = share of two sums in %), worst p95 latency (p95_ms, highest) or error log lines (count of a histogram, total). Follows the page's time range and live refresh. Use stat for numbers from SQL, timeseries for the full chart.

**Data:** a page query (property `queryName`), many rows.

A named page query of a telemetry provider with a time column, e.g. telemetry.traces view rates or telemetry.logs view histogram; values are summed over series per bucket first.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Value` | Title above the number; 't:key' allowed. |
| `queryName` | string |  | Named page query of a telemetry provider with a time column. |
| `valueField` | string | `value` | Column with the value, or a/b for the share of two sums in percent (errors/calls). |
| `reduce` | string | `avg` | Over the range: avg (mean), sum (total), max, min or last. |
| `unit` | string | `short` | short, percent, percentunit, ms, s, reqps, bytes or none (a/b defaults to percent). |
| `decimals` | string |  | Fixed decimals; empty = automatic. |
| `thresholds` | string |  | Colour from a value on, e.g. 1:warning, 5:critical. |
| `caption` | string |  | Small text under the number, e.g. 'all services'. |
| `defaultRange` | string | `-1h` | Range when the page has no time range of its own: -15m, -1h, -6h, -24h or -7d. |

**Pitfalls:**

- Mean of a latency percentile across services is meaningless; use max for p95_ms.
- A total (sum) over a range without rows shows 0; other reductions show a dash.

Minimal example:

```json
{
  "id": "telemetrystat",
  "type": "telemetrystat",
  "content": "Requests per second",
  "properties": {
    "queryName": "rates",
    "valueField": "per_second",
    "unit": "reqps"
  }
}
```

## Time series (`timeseries`)

A TIME SERIES panel over a telemetry page query in long format (time, series, value): metrics of telemetry.metrics (view series) or calls, errors and latency per service of telemetry.traces (view rates). Lines, areas or bars, stacked or not; a CROSSHAIR shared by every chart of the page with a tooltip of all series; DRAG TO ZOOM sets the page's time range; a legend as names or as a table with min, mean, max and last (click shows only that series); units such as req/s, ms, %, bytes; thresholds as dashed lines. Follows the page's time range and live refresh. Use chart for business data from SQL, telemetrystat for one number.

**Data:** a page query (property `queryName`), many rows.

A named page query of telemetry.metrics (params name, aggregation, optional groupBy) or telemetry.traces with view rates; the widget sets from, to and step (about one bucket per 8 px) unless the query fixes step.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Time series` | Widget title; 't:key' allowed. Empty = no title. |
| `queryName` | string |  | Named page query of telemetry.metrics or telemetry.traces (view rates). |
| `timeField` | string | `time` | Column with the bucket start (default time). |
| `seriesField` | string | `series` | Column that names the series (default series; service for rates). |
| `valueField` | string | `value` | Column with the value, e.g. value, per_second, error_rate, p95_ms. |
| `display` | string | `line` | line, area or bars. |
| `stacked` | string | `false` | Stack the series (areas or bars add up). |
| `unit` | string | `short` | short, percent (0-100), percentunit (0-1), ms, s, reqps, bytes or none. |
| `decimals` | string |  | Fixed decimals; empty = automatic. |
| `legend` | string | `list` | list (names), table (min, mean, max, last) or hidden. |
| `chartHeight` | string | `220` | Height of the plot in px (at least 120, default 220). |
| `thresholds` | string |  | Dashed lines, e.g. 5:warning, 10:critical. |
| `defaultRange` | string | `-1h` | Range when the page has no time range of its own: -15m, -1h, -6h, -24h or -7d. |

**Pitfalls:**

- The query must answer rows in long format with a time column; a wide table (one column per series) does not work.
- Percent of a share (error_rate) must not be stacked: stacked shares add up to more than 100 %.
- A fixed step in the page query wins over the width-based step; with long ranges keep it coarse (at most 2000 buckets).

Minimal example:

```json
{
  "id": "timeseries",
  "type": "timeseries",
  "content": "Requests per second",
  "properties": {
    "queryName": "rates",
    "seriesField": "service",
    "valueField": "per_second",
    "unit": "reqps"
  }
}
```

## Timeline (`timeline`)

Vertical list of dated events (marker + connector line, time, title, text; timelineStyle 'outline' = day headers, line icons and status shapes like the event timeline) from MANY rows - e.g. order history, status changes, reviewer actions, shipment events. Use recordtimeline for the few date milestones of ONE record on a horizontal line, statetimeline for durations of states per entity (Gantt-like segments), comment for editable notes.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``, ``, ``.

Rows: 1) queryName (named page query, preferred); 2) component.dataset + properties.query (own SQL with dataLimit, ${column} from the listenTo row, reloads on row-selected/filters/data change). Rows are sorted client-side by timeField (sortOrder) and cut to dataLimit.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Header title of the widget. 't:key' allowed. Empty = no header. |
| `queryName` | string |  | Named page query supplying the events (preferred). When it exists, query/dataset are ignored. |
| `query` | string |  | SQL of the widget's own query, run against component.dataset via POST /api/datasets/<id>/query. Placeholders: ${column} of the selected row (listenTo), ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${t:key}, {{...}} (SQL-escaped). Only used when queryName is empty or names no existing page query. |
| `timeField` | string |  | Column with the event time (ISO string, JDBC 'YYYY-MM-DD HH:mm:ss', epoch ms). Empty = first column of the first row. Unparseable times sort as 0. |
| `titleField` | string |  | Column name, OR a template when it contains '${' (e.g. '${event_type} by ${actor}', {{...}} too). The result is translated when it is a 't:key' (so a column may hold 't:order.created'). |
| `textField` | string |  | Description line, column name or '${...}' template (same rules as titleField). Ignored when textFields has entries. Line breaks are kept. |
| `sortOrder` | enum | `desc` | desc = newest first (default), asc = oldest first. |
| `timelineStyle` | enum | `outline` | Look: 'outline' (createNew default) = the shared timeline look (day headers, line icons on light discs, neutral rail, status as shape and pill, clock time at the right); missing/'classic' = the list as before. |
| `timeFormat` | enum | `datetime` | Time display: datetime/date/time = browser locale (toLocaleString/-DateString/-TimeString), raw = value as delivered. With timeZone only 'datetime' changes (see timeZone). |
| `dataLimit` | number | `100` | String: max events shown (default 100; <=0/invalid = 100). Also the server limit of the own SQL. When more rows exist a note 'Display limited to N events' appears. |
| `defaultColor` | string | `#2f5ba8` | CSS colour of markers without colorField value (default '#2f5ba8'). |
| `dataset` | string |  | Dataset id (as string) for the widget's own SQL in properties.query. Fallback path; prefer queryName. |
| `textFields` | json-array | `[]` | JSON string: formatted description built from several columns, joined with ' · '; replaces textField when non-empty. Max 8 entries rendered (the editor allows 24); entries without string 'field' are dropped; invalid JSON = ignored. Null/absent values are skipped. |
| `colorField` | string |  | Column with a CSS colour per event (marker ring or icon colour). Empty value = defaultColor. |
| `iconField` | string |  | Column with an icon spec per event ('AlertTriangle', 'FaUser', 'fas fa-user', 'shopping-cart'); replaces the dot marker. Unknown = dot. |
| `statusField` | string |  | Outline look: column with a status per event (critical, delayed, ok ...): shown as shape + colour on the icon disc and as a pill under the text. |
| `timeZone` | string |  | IANA zone, e.g. 'Europe/Paris'. Only with timeFormat 'datetime': time printed as '28 Oct, 14:05' (day-month style of the locale, no seconds, year only with includeYear) in that zone. Values WITH offset/epoch are converted; local JDBC strings 'YYYY-MM-DD HH:mm:ss' are shown as wall clock, never shifted. |
| `includeYear` | boolean | `false` | String 'true' adds the year to the timeZone format (only used together with timeZone). |
| `emptyText` | string |  | Text when there are no events ('t:' allowed). Default 'No events'. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row (only for ${column} placeholders in the own SQL). Empty = 'capiscoSelectedRow' (row last selected in any aggrid/table/list). |

**Events:** emits none; listens to `row-selected / appbuilder-filters-changed / appbuilder-data-changed (own SQL path only)`, `named query updates (queryName)`.

**Pitfalls:**

- There is NO height property: the widget fills its cell and scrolls internally; give the tile a height via the container (e.g. flowHeight).
- Without timeField the FIRST column of the row is used as time - put the time column first or set timeField.
- titleField/textField are a column name unless they contain '${'; '${event_type}' and 'event_type' render the same, but 'Event: event_type' prints the literal text.
- timeZone has no effect unless timeFormat is 'datetime'; without timeZone times use the browser zone and locale.
- textFields renders at most 8 entries; textField is ignored as soon as textFields is a non-empty valid array.
- Sorting is client-side by parsed time; values that do not parse (e.g. '28.10.2026 14:00') sort as 0.

Minimal example:

```json
{
  "id": "timeline-1",
  "type": "timeline",
  "content": "Order history",
  "properties": {
    "queryName": "orderEvents",
    "timeField": "event_ts",
    "titleField": "event_type",
    "textField": "comment"
  }
}
```

## Trace view (`traceview`)

The TRACES of a telemetry source: a search line (service:, status:Error, duration>500ms, free text on the operation), durations over time as a SCATTER (errors red, drag zooms the page's time range, a click opens the trace), a list with duration bars and service colours, and one trace as a WATERFALL in a side window with the span tree, critical path, span details, its LOG LINES and span actions that START WORKFLOWS. With traceId bound to a page parameter it shows that trace straight away. Use logview for log lines, graph on telemetry.traces (view edges) for the service map, timeseries on view rates for RED charts.

**Data:** a page query (property `queryName`), many rows.

Only a named page query of the provider telemetry.traces whose param source names the telemetry source; the widget sets view (list or trace), traceId and the filters itself.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Traces` | Widget title; 't:key' allowed. Empty = no title. |
| `queryName` (required) | string |  | Named page query of the provider telemetry.traces (param source = dataset:<name> or connector:<target>). |
| `traceId` | string |  | Show this trace instead of the list, e.g. {{params.trace}}. |
| `defaultRange` | string | `-1h` | Range when the page has no time range of its own: -15m, -1h, -6h, -24h or -7d. |
| `limit` | number | `300` | Most traces in the list and the scatter (up to 2000). |
| `initialSearch` | string |  | Search the list starts with, e.g. status:Error duration>500ms. |
| `logQueryName` | string |  | Page query of telemetry.logs: the trace window gets a tab with the trace's log lines. Empty = no log tab. |
| `logLink` | string |  | Page link for 'Logs of this span' with {trace_id} and {span_id}; empty = no link. |
| `spanActions` | string |  | JSON list of actions on an opened span: {label, workflow:{workflowName}} starts the workflow with the span as selectedRow. |

**Pitfalls:**

- The page query must use the provider telemetry.traces.
- status:Error and service: filter the ROOT span of a trace; a trace whose error sits deeper shows up through its error count.
- On a page with 'Time range & filters' the list follows the page's range.

Minimal example:

```json
{
  "id": "traceview",
  "type": "traceview",
  "content": "Traces",
  "properties": {
    "queryName": "traces"
  }
}
```

## Tree (`tree`)

Expandable hierarchy built from a flat result with id/parent columns (e.g. customer -> order -> item, category groups). Clicking a node selects that row. Use it only for parent/child data; for flat lists use list or aggrid.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

1) properties.queryName -> named page query; 2) component.dataset + properties.query -> own POST /api/datasets/{id}/query (limit=dataLimit), placeholders resolved SQL-safe against window[listenTo]; reloads on row-selected from other widgets (if resolved SQL changed), appbuilder-filters-changed, appbuilder-data-changed. In edit mode without data a sample tree is shown.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Widget header; 't:key' translated. |
| `queryName` | string |  | Named page query (preferred). |
| `query` | string |  | Own SQL fallback (needs component.dataset); ${field}/${param.x}/${filter.x}/${input.x}/{{...}} substituted SQL-safe. |
| `idField` | string | `id` | Node id column; empty -> 'id'. Rows with an empty id get a synthetic key; duplicate ids keep only the first row. |
| `parentField` | string | `parent_id` | Parent id column; empty -> 'parent_id'. |
| `labelField` | string |  | Column name, or a template if it contains '${' (e.g. '${name} (${type})', resolved against the node row incl. {{...}}). Empty -> the node id is shown. |
| `initialDepth` | number | `1` | Levels expanded initially (string). Values below 1 behave like 1. |
| `dataLimit` | number | `100` | Max rows used to build the tree (string; invalid/<=0 -> 100); also the server limit of the own query. A note shows when more were delivered. |
| `dataset` | string |  | Dataset id for the own query. |
| `iconField` | string |  | Column holding an icon spec (lucide name or icon class) per node. |
| `rootValue` | string |  | Parent value that marks a root (e.g. '0'). Rows with empty parent, parent = own id, parent = rootValue, or an unknown parent are roots. |
| `emptyText` | string |  | Text when there are no nodes; 't:key' allowed. Fallback 'No entries'. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable used to fill placeholders of the own SQL query. |

**Events:** emits `row-selected (detail.data = node row, detail.componentId); sets window.capiscoSelectedRow, capiscoSelectedRows, capiscoSelectedRowOwner`; listens to `row-selected (own query path)`, `appbuilder-filters-changed`, `appbuilder-data-changed`.

**Pitfalls:**

- dataLimit is applied BEFORE building the tree: cut-off parents make their children appear as roots.
- Nodes in cycles are unreachable and silently not rendered; rendering stops at depth 50.
- Clicking a node overwrites window.capiscoSelectedRow, which other selection-driven widgets then show.

Minimal example:

```json
{
  "id": "tree-1",
  "type": "tree",
  "content": "Order structure",
  "properties": {
    "queryName": "orderTree",
    "idField": "id",
    "parentField": "parent_id",
    "labelField": "label"
  }
}
```

## Value table (`delimitedtable`)

Renders a small read-only table built from ONE text value of a record (e.g. a field of the selected order that holds 'Store A;DE;12.50\|Store B;FR;3.00' or a CSV text with a header line). Use it when the rows are packed inside a single column; for real query result rows use aggrid (lists) or table, for one record's fields use keyvalue or contentviewtable.

Source row: 1) properties.queryName -> first row of that named page query (if the page defines it); 2) otherwise the selected row from window[listenTo] (default 'capiscoSelectedRow'), re-read on 'row-selected' and polled every 1 s. The value template is filled from that row, then split. No dataset/query path of its own.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Value table` | Title above the table. 't:key' is translated; ${field} placeholders are filled from the source row, and title parts whose placeholders are all empty are dropped (substituteVarsInTitle). Empty = no title bar. |
| `value` (required) | string |  | Template for the text to split, e.g. '${tags}'. Resolves ${field} (source row), ${param.x}, ${filter.x}, ${input.x}, ${user.*}, ${t:key}. NOT resolved: {{...}} bindings. Empty or whitespace -> no rows. |
| `lineSeparator` | string | `\|` | Separator between rows (separator mode only). Empty falls back to '\|'. Plain string split, not a regex. Rows are trimmed and empty rows dropped. |
| `fieldSeparator` | string | `;` | Separator between fields of a row (separator mode only). Empty falls back to ';'. Missing fields become '', surplus fields are discarded. |
| `columns` | json-array | `[]` | JSON string (an array is also accepted). Separator mode: REQUIRED, defines the columns in field order (column i gets field i). CSV mode: optional presentation rules; a rule binds to a CSV column by exact header text or by position name 'c0','c1',...; unconfigured CSV columns show their raw text with the header as label. Entries without a string 'name' are ignored; max 500. Invalid JSON = no columns. |
| `listenTo` | string | `capiscoSelectedRow` | Name of the window variable holding the selected row. Ignored when queryName is set. |
| `format` | enum |  | '' (default) = split by lineSeparator/fieldSeparator and map fields positionally to columns; 'csv' = standard CSV (comma separated, double-quote escaping) whose FIRST line is the header. |
| `queryName` | string |  | Named page query; its first row is the source row for the value template (instead of the selection). Shows loading/error with retry while the query runs. |
| `timeZone` | string |  | IANA display zone for 'timestamp' columns (e.g. 'Europe/Paris'). Overrides a column timeZone when the column has one; otherwise passed to the legacy date formatter. |
| `hideWhenEmpty` | boolean | `false` | true or 'true': in view mode the widget renders nothing when there are no rows (and no load/error). Default: shows 'Please select a row' / 'No data available for this selection'. |
| `columnNavigation` | enum | `pages` | CSV mode only. 'pages' (default) shows columns in groups with Previous/Next; 'scroll' shows all columns with horizontal scrolling. |
| `columnPageSize` | number | `30` | CSV mode with columnNavigation 'pages': columns per group. String or number; invalid/<=0 -> 30; clamped to 1..100. |
| `defaultFormatProfileId` | string |  | CSV mode only (not in the panel): format profile id applied to every CSV column unless the column rule overrides it. |

**Events:** emits none; listens to `row-selected (re-reads window[listenTo]; also polled every 1 s)`.

**Pitfalls:**

- Separator mode with columns '[]' (the createNew default) renders NO rows - you must list one column per field.
- CSV mode only understands comma-separated CSV (lineSeparator/fieldSeparator are ignored); at most 100 data rows are shown, with a 'Showing x of y rows' note.
- value uses substituteVars, so {{...}} bindings are not resolved there; use ${field}.
- Numbers are only formatted when format is 'number' AND the text is a plain numeric literal; everything else stays raw text.
- When queryName names a query the page does not define, it falls back to the selection (query.exists is false).
- In edit mode without a selected row, separator mode shows a sample 'Example A;1;active\|Example B;2;locked' mapped onto your columns.

Minimal example:

```json
{
  "id": "delimitedtable-1",
  "type": "delimitedtable",
  "content": "Customer matches",
  "properties": {
    "value": "${tags}",
    "lineSeparator": "|",
    "fieldSeparator": ";",
    "columns": "[{\"name\": \"customer_name\", \"label\": \"Customer\"}, {\"name\": \"customer_country\", \"label\": \"t:order.customerCountry\"}, {\"name\": \"amount\", \"label\": \"Amount\", \"format\": \"number\", \"decimals\": 2, \"align\": \"right\"}]",
    "listenTo": "capiscoSelectedRow"
  }
}
```

## Waterfall (`waterfall`)

Waterfall decomposing a total into signed steps (positive/negative coloured), with optional total bars from zero (e.g. opening balance -> revenue -> costs -> closing). Use waterfall for additive contributions; funnel for shrinking stages, chart for independent values.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

One row per step in display order (ORDER BY). A total row draws the running total from zero: its value if present, otherwise the current running total, and resets the running total to it. Non-total rows without a numeric value are skipped. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Waterfall` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Waterfall'. createNew sets 'Waterfall'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `labelField` (required) | string |  | Caption column. Empty -> 'step'. |
| `valueField` (required) | string |  | Signed numeric column. Empty -> 'value'. |
| `isTotalField` | string |  | Column marking total rows. Truthy = anything except null/''/false/0/'false'/'0'/'no'/'n'. Empty -> 'is_total'. |
| `dataLimit` | number | `200` | Stored as string (e.g. '200'), parsed with parseInt; unparsable -> 200. Also applied to named-query rows: only the first N steps are drawn, with a notice. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. labelField -> 'step', valueField -> 'value', isTotalField -> 'is_total'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Steps are drawn in row order; without ORDER BY the bridge is meaningless.
- A total row with a value RESETS the running total to that value (it is not checked against the sum).

Minimal example:

```json
{
  "id": "waterfall-1",
  "type": "waterfall",
  "content": "Profit bridge",
  "properties": {
    "queryName": "profitBridge",
    "labelField": "step",
    "valueField": "amount",
    "isTotalField": "is_total"
  }
}
```

## Word cloud (`wordcloud`)

Word cloud of terms sized by frequency or summed weight (deterministic, descending rows, no spiral layout), e.g. most frequent customer names or tags. Use it for a quick qualitative overview; a bar chart is better for exact ranking.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Font size by square root of weight (12..34 px). Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Word cloud` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Word cloud'. createNew sets 'Word cloud'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `textField` (required) | string |  | Term column. Empty -> 'term'. |
| `weightField` | string |  | Optional weight column; non-positive weights are ignored. |
| `maxWords` | number | `60` | Max terms shown (string, createNew '60'); the heaviest are kept, the table twin lists all. |
| `dataLimit` | number | `20000` | Stored as string (e.g. '20000'), parsed with parseInt; unparsable -> 20000. Own query row limit only. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. textField -> 'term'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- Colours only separate neighbours (rotating by rank) and carry no meaning.

Minimal example:

```json
{
  "id": "wordcloud-1",
  "type": "wordcloud",
  "content": "Frequent customers",
  "properties": {
    "queryName": "orderList",
    "textField": "customer_name"
  }
}
```
