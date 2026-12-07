# Widgets: Layout

Structure on a page: tabs, sections, containers and spacing.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[Accordion](#accordion-accordion) · [Card](#card-card) · [Divider](#divider-divider) · [KPI tile](#kpi-tile-stat) · [Modal](#modal-modal) · [Page break](#page-break-pagebreak) · [Progress](#progress-progress) · [Table of contents](#table-of-contents-toc)

## Accordion (`accordion`)

Collapsible sections of static HTML/text defined in JSON (help texts, procedure steps, explanations). Sections hold text only, not widgets - to collapse widgets use the generic collapsible/disclosureGroup options or a container with sectionTabs; use tabs for switching views.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not used by this widget. |
| `sections` | json-array | `[   {     "id": "sec1",     "title": "Section 1",     "content": "<p>Content 1</p>"   },   {     "id": "sec2",     "title": "Section 2",     "content": "<p>Content 2</p>"   } ]` | JSON string: sections in order. An entry needs at least id, title or label; missing id = 'sec<n>'. Invalid JSON = nothing (editor shows samples). |
| `allowMultiple` | boolean | `true` | String; only 'false' means one open section at a time (empty/'true' = several). |
| `defaultOpen` | string |  | Section ids open initially: comma list 'how,sla' or JSON array string. Empty = all closed. With allowMultiple 'false' only the first id is used. |
| `contentIsHtml` | boolean | `true` | String; only 'false' renders content as plain text (line breaks kept). Default: sanitised HTML. |

**Events:** emits `appbuilder-accordion-toggled (detail {componentId, sectionId, open, openIds}; viewer only)`; listens to none.

**Pitfalls:**

- Section content cannot reference fields of the selected row (${column} resolves to empty).
- Sanitising removes <script>, <style>, <iframe>, on* handlers and javascript: links.

Minimal example:

```json
{
  "id": "accordion-1",
  "type": "accordion",
  "properties": {
    "sections": "[{\"id\":\"s1\",\"title\":\"What to check\",\"content\":\"<p>Verify the customer contact.</p>\"}]"
  }
}
```

## Card (`card`)

Framed static content block: title, subtitle, icon, HTML body and footer. It does NOT contain other widgets - to frame a group of widgets set the container's appearance ('card'/'panel'). Use stat/bignumber for numbers.

Texts resolve 't:', ${param.x}/${filter.x}/${input.x} and {{...}} bindings.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `<p>Card content</p>` | Body: sanitised HTML (bodyIsHtml) or text. |
| `title` | string | `Title` | Header title. |
| `subtitle` | string |  | Small line under the title. |
| `icon` | string |  | Icon name (Lucide/react-icons/FontAwesome). |
| `iconColor` | string | `#2f5ba8` | Icon colour. |
| `footer` | string |  | Footer text. |
| `shadow` | enum | `none` | Shadow. |
| `borderWidth` | number | `1` | Border px. |
| `borderColor` | string |  | Border colour (default theme border). |
| `radius` | number |  | Corner radius px. |
| `background` | string |  | Background colour; neutral tones adapt to dark mode. Empty = theme surface. |
| `padding` | number | `16` | Inner padding px. |
| `bodyIsHtml` | boolean | `true` | 'true' (default) = HTML body, 'false' = plain text. |
| `iconSize` | number | `20` | Icon size in px. |

**Pitfalls:**

- Default background '#ffffff' and border colours are fixed values in createNew; remove them to follow the theme.
- Widgets cannot be nested inside a card.

Minimal example:

```json
{
  "id": "info-card",
  "type": "card",
  "content": "<p>Orders older than 30 days are escalated.</p>",
  "properties": {
    "title": "Escalation rule"
  }
}
```

## Divider (`divider`)

Horizontal separator line, optionally with an embedded label. Use heading for real section titles, container appearance for framing.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Fallback label when properties.text is empty. |
| `text` | string |  | Label inside the line ('t:', ${param.x} and {{...}} allowed). Empty = plain line. |
| `align` | enum | `center` | Label position. |
| `thickness` | number | `1` | Line thickness in px (string). |
| `color` | string | `#e8e9ec` | Line colour. |
| `lineStyle` | enum | `solid` | CSS border style. |
| `textColor` | string | `#656c7a` | Label colour. |
| `marginY` | number | `12` | Vertical margin in px (string). |

Minimal example:

```json
{
  "id": "sep",
  "type": "divider",
  "content": "",
  "properties": {}
}
```

## KPI tile (`stat`)

Compact KPI tile: label, one value with unit, optional +/- trend arrow and an icon; optionally clickable. Use it for rows of simple counters on detail pages (open orders, overdue count, sum of amounts). A history column (historyField) draws the same sparkline as bignumber. Use bignumber when the value needs compact formatting or a comparison delta; gauge for one value against a limit/target; sparkline for the trend line itself; progress for a share of a maximum (bar/ring).

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Value precedence: 1) queryName + agg != 'first' (+ valueField, or agg 'count' without field) -> aggregate over all rows; 2) queryName + valueField -> row[0][valueField]; 3) properties.value (placeholders resolved against the FIRST row of queryName, or nothing). No own SQL/dataset path and no listenTo: ${column} only works with queryName. With agg 'first' one row is enough.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not used by this widget (leave ''). |
| `label` | string | `Big number` | Caption above the value (shown in capitals unless uppercaseLabel is 'false'). 't:key' allowed; ${column} of the first query row, ${param.x}, {{...}} resolved. Empty in the viewer = no caption. |
| `value` | string | `0` | Fixed value or template, used when no query field/aggregate supplies one. 't:key', ${column} (first row of queryName), ${param.x}, ${filter.x}, ${input.x}, {{queries.x.data.length}} etc. allowed. Shown as text; decimals is applied only if the result is a plain number. |
| `unit` | string |  | Small text after the value (EUR, %, ms). 't:key' and placeholders allowed. |
| `queryName` | string |  | Named page query (layout.queries[].name) that supplies the value/trend. Empty = only properties.value/trend are shown. |
| `valueField` | string |  | Column of the query result holding the value (see agg). Empty with agg 'first' = use properties.value. |
| `trend` | string |  | Fixed trend number or template (${column}, ${param.x}); '+', '%' and spaces are stripped before parsing, e.g. '-4.2' or '+3%'. Non-numeric = no trend line. Used when trendField is empty or missing in the row. |
| `trendField` | string |  | Column of the FIRST query row holding the trend number (overrides trend). |
| `trendSuffix` | string | `%` | Text appended to the trend number (default '%'; '' for none, ' pp' etc.). |
| `invertTrendColor` | boolean | `false` | String 'true'/'false' (only 'true' or real true is on): on = rising is red, falling green (for error counts, losses). Off = rising green. Zero is grey. |
| `icon` | string |  | Icon on the right: Lucide name ('ShieldAlert'), react-icons name ('FaShoppingCart'), FontAwesome class ('fas fa-user') or kebab name ('shopping-cart'). Empty/unknown = no icon. |
| `iconColor` | string |  | CSS colour of the icon (default '#2f5ba8'). |
| `valueColor` | string |  | CSS colour of the value (default '#16181d'; a fixed dark colour - set e.g. 'var(--apb-heading)' for dark themes). |
| `align` | enum | `left` | Alignment of label/value/trend in the tile. left = text left and icon right. |
| `decimals` | number |  | String: number of decimals (0-10) applied with toFixed when the value is numeric. Empty = value shown as delivered (an avg can show 15 decimals - set it for avg). No thousands separators are added. |
| `format` | string |  | Number format of a numeric value, the chart format vocabulary: integer \| decimal:N \| percent[:N] (value is a share 0-1: 0.00867 -> 0.87 % with percent:2) \| currency:CCC[:N] \| duration:ms \| duration:s \| compact[:N]. Empty = the format of valueField's column in a chart page query's answer (columns[].format), else decimals as before. Wins over decimals. The widget editor's 'Number format' writes it. |
| `clickEvent` | string | `appbuilder-stat-click` | Name of the DOM CustomEvent dispatched on document when the tile is clicked (viewer only), detail = {componentId, action: clickAction, label, value, target: <this component's id>}. Empty = not clickable. Default 'appbuilder-stat-click' has NO built-in listener. |
| `clickAction` | string |  | Free text passed as detail.action in the click event (lets one listener distinguish tiles). |
| `uppercaseLabel` | boolean | `true` | String 'false' shows the label as written (no capitals, no letter spacing), the same as the bignumber tile. Default: capitals in the standard layout. |
| `agg` | enum | `first` | Aggregation over ALL rows of the query (utils/aggregate.ts): 'first' = value of the first row (default); 'sum' / 'avg' / 'min' / 'max' = over the numeric values of valueField (non-numeric/null values are skipped; "1'234", "12,5" are parsed); 'count' = rows where valueField is not null/undefined (without valueField: all rows - stat only); 'countTrue' / 'countFalse' = rows whose valueField is true/'true' resp. false/'false' (case-insensitive; 1/0, 'Y'/'N' do NOT count). No numeric value at all -> no value ('-'). Requires queryName; while the query loads, '...' is shown. |
| `description` | string |  | Optional quiet line under the caption, e.g. 'Last 30 days' (as in bignumber); one line, cut with … (full text on hover). Empty or blank = no extra line. 't:key' allowed. In density 'compact' it is part of the hover text. |
| `historyField` | string |  | Column of the page query with the history values: the sparkline of the last 12 points, drawn like bignumber's (standard density only). With agg other than 'first' and a timeField the rows of one point in time are aggregated first. Empty = no sparkline. |
| `timeField` | string |  | Column to sort the history by (ascending); dates or strings. Empty = row order. |
| `showSparkline` | boolean | `true` | String; only 'false' hides the sparkline (needs historyField and >= 2 points). |
| `density` | enum | `standard` | standard = label above a large value (about 80 px high); compact = one slim line: small icon, label (cut with an ellipsis, full text on hover), value, unit, trend (about 32 px high) - for a strip of counters above a list. align is ignored in compact; the value colour defaults to the theme text colour there. |

**Events:** emits `<clickEvent> (default 'appbuilder-stat-click'; detail {componentId, action, label, value, target})`; listens to `named query updates (queryName)`.

**Pitfalls:**

- createNew sets value '0' and label 'Big number': with a queryName whose valueField is missing in the row, the tile silently shows '0'. Clear value or check the column name.
- agg 'count' WITHOUT valueField counts all rows (stat only - bignumber needs a valueField for every aggregate).
- countTrue/countFalse only count true/false or 'true'/'false'; numeric 1/0 or 'Y'/'N' flags count as neither - compute such counts in SQL.
- trendField is always read from the FIRST row, even when the value is aggregated over all rows.
- Default clickEvent 'appbuilder-stat-click' makes the tile look clickable (pointer) although nothing listens; set clickEvent '' for a plain tile. Setting clickEvent to 'appbuilder-open-modal' does NOT open a modal: detail.target is the tile's own id, not the modal's.
- No own SQL/dataset and no selection (listenTo) support: data only via a named page query.
- decimals does not add thousands separators (12345.5 -> '12345.50'); use bignumber for formatted numbers.

Minimal example:

```json
{
  "id": "stat-open-orders",
  "type": "stat",
  "properties": {
    "label": "Open orders",
    "queryName": "orderList",
    "agg": "count",
    "clickEvent": ""
  }
}
```

## Modal (`modal`)

Dialog overlay with title, HTML/text body and a close button, opened by an event (typically a button handler 'showModal'). Use it for confirmations/explanations with record values passed in; it shows HTML only, not other widgets - for detail panels use a container with visibleWhen or a separate page.

Opening: a DOM CustomEvent named openOn (default 'appbuilder-open-modal') with detail {target: '<this modal id>', data: {...}}. Easiest: a button with events {"onClick":[{"id":"h1","eventName":"onClick","actionType":"showModal","config":{"modalId":"<modal id>","data":{"order_id":"{{selection.order_id}}"}}}]} - the event manager resolves {{...}} in config and dispatches appbuilder-open-modal {target: modalId, data}. detail.data fields fill ${field} in title and content. Closing: close button, overlay click (closeOnOverlay), Escape, or closeOn event / actionType 'closeModal' {modalId}. No target (empty/missing) = EVERY modal listening on that event opens/closes.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `<p>Dialog content</p>` | Dialog body: HTML (sanitised) or text (contentIsHtml 'false'). 't:key' allowed; ${field} from detail.data of the open event, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `title` | string | `Dialog` | Dialog title; 't:key' and ${field} from detail.data allowed. Empty = 'Dialog'. |
| `openOn` | string | `appbuilder-open-modal` | DOM event name that opens the dialog (default 'appbuilder-open-modal'; the showModal action always dispatches this name). |
| `closeOn` | string | `appbuilder-close-modal` | DOM event name that closes it (default 'appbuilder-close-modal'; used by the closeModal action). |
| `closeLabel` | string | `Close` | Text of the close button ('t:key' allowed). Empty = 'Close'. |
| `width` | number | `480` | String: dialog width in px (default 480; max 92% of the viewport, height max 85vh with scrolling). |
| `closeOnOverlay` | boolean | `true` | String; only 'false' keeps the dialog open on a click outside it. |
| `contentIsHtml` | boolean | `true` | String; only 'false' renders content as plain text (line breaks kept). |

**Events:** emits `appbuilder-modal-closed (detail {componentId}; on close button/overlay, NOT on Escape or closeOn)`; listens to `<openOn> (detail.target = this id or empty, detail.data = values)`, `<closeOn>`, `keydown Escape`.

**Pitfalls:**

- The modal's id must equal the showModal config.modalId; a showModal without modalId opens ALL modals on the page.
- Without detail.data the ${field} placeholders render empty - pass the values in config.data ({{selection.x}} works there).
- In the viewer a closed modal renders nothing but its tile/cell may still take space in the layout; put it at the end of a container.
- The body is HTML only; widgets cannot be nested in a modal.
- Escape closes every open modal and does not fire appbuilder-modal-closed.

Minimal example:

```json
{
  "id": "modal-help",
  "type": "modal",
  "content": "<p>Orders are closed automatically after 30 days.</p>",
  "properties": {
    "title": "Help"
  }
}
```

## Page break (`pagebreak`)

Forces a page break in print and in reports: everything after it starts on a new page. On screen a thin dashed line. Use print.breakBefore/breakAfter on a component for the same without an extra block.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Internal title only (never shown). |

**Pitfalls:**

- A page break at the very start of a page does nothing (no empty pages).
- Only reports and printing act on it; the screen viewer just draws a line.

Minimal example:

```json
{
  "id": "break1",
  "type": "pagebreak",
  "content": "",
  "properties": {}
}
```

## Progress (`progress`)

Bar or ring showing value/max as a percentage with threshold colours (e.g. SLA used, orders closed of total, completion 0-100). Use stat/bignumber for absolute figures, gauge for one value against a limit with a status word/target marker.

Optional: queryName -> first row supplies valueField/maxField and ${column} in value/max/label; without it value/max are fixed or placeholders (${param.x}, {{...}}).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Not used by this widget. |
| `label` | string |  | Caption ('t:key', ${column} of the first query row, {{...}} allowed). Bar: left above the bar; ring: below. |
| `value` | string | `35` | Current value as number or template (${column}, ${param.x}, {{queries.x.data.length}}). Used when valueField is empty/missing. Non-numeric = 0 (35 in the editor). |
| `max` | string | `100` | Maximum as number or template. <= 0 or non-numeric = 100. |
| `queryName` | string |  | Named page query; its FIRST row feeds valueField/maxField and the placeholders. |
| `valueField` | string |  | Column of the first row with the value (overrides value). |
| `maxField` | string |  | Column of the first row with the maximum (overrides max). |
| `variant` | enum | `bar` | bar = horizontal bar (default), ring = circular. |
| `showPercent` | boolean | `true` | String; only 'false' hides the rounded percentage (empty/'true' = shown). |
| `barHeight` | number | `10` | String: bar height in px (default 10). |
| `ringSize` | number | `96` | String: ring diameter in px (default 96). |
| `ringThickness` | number | `10` | String: ring stroke in px (default 10). |
| `color` | string | `#2f5ba8` | Fill colour when thresholds is empty/invalid (default '#2f5ba8'). |
| `trackColor` | string | `#e8e9ec` | Colour of the unfilled track (default '#e8e9ec'). |
| `thresholds` | json-array | `[   {     "max": 50,     "color": "#1c7a52"   },   {     "max": 80,     "color": "#a2670f"   },   {     "max": 100,     "color": "#c02f2f"   } ]` | JSON string: colour bands on the PERCENTAGE (0-100), sorted by max; the first band with percent <= max wins, above the last band its colour. Entries need numeric max and a color. Non-empty thresholds override color. |

**Events:** emits none; listens to `named query updates (queryName)`.

**Pitfalls:**

- The createNew default thresholds (green/amber/red) override color - clear thresholds to use a single colour.
- Threshold max is a percentage of max, not a value in the data's units.
- Percent is clamped to 0-100; no own SQL/dataset path.

Minimal example:

```json
{
  "id": "progress-1",
  "type": "progress",
  "properties": {
    "label": "Orders closed",
    "value": "42",
    "max": "120"
  }
}
```

## Table of contents (`toc`)

Table of contents from the page's heading components (properties.level h1-h3). In a report (pageType report) each entry shows its printed page number; on screen the entries jump to the headings.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string |  | Internal title only (never shown). |
| `title` | string |  | Heading of the list ('t:key' allowed). Empty = report.toc.title ('Contents'). |
| `depth` | number | `2` | Heading levels listed, 1-3 (overrides settings.report.toc.depth in a report). |

**Pitfalls:**

- A heading with print.toc = false is left out.
- settings.report.toc.enabled adds a table of contents at the start of a report even without this component.

Minimal example:

```json
{
  "id": "toc1",
  "type": "toc",
  "content": "",
  "properties": {}
}
```
