# Widgets: Analytics

Charts and indicators for numbers over time and categories.

Generated from the widget catalogue of the App Builder; do not edit by hand. How pages, queries and buttons
work: [Page queries, buttons and scripts](page-queries.md). All families: [Widgets](widgets.md).

[Bullet](#bullet-bullet) · [Calendar heatmap](#calendar-heatmap-calendarheatmap) · [Gantt](#gantt-gantt) · [Horizon](#horizon-horizon) · [Partition](#partition-partition) · [Radar](#radar-radar) · [Sparkline](#sparkline-sparkline) · [Sunburst](#sunburst-sunburst) · [Time-series table](#time-series-table-timeseriestable) · [Treemap](#treemap-treemap) · [World map by value](#world-map-by-value-choropleth)

## Bullet (`bullet`)

Bullet: actual against target, horizontal, several rows - neutral qualitative ranges behind (darkest = poor), the actual value as a slim bar, the target as a tick; value and gap to target in text at the right. Use gauge for one value, bignumber for a KPI with trend.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Chart query: x = label (optional), metric 1 = actual, metric 2 = target, metrics 3.. = range bounds. One row per bullet. Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Actual vs. target` | Title (t:key allowed). Empty -> 'Actual vs. target'. createNew sets 'Actual vs. target'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `labelField` | string |  | Label column. Empty -> x of a chart answer. |
| `valueField` (required) | string |  | Actual value column. Empty -> metric 1 of a chart answer. |
| `targetField` | string |  | Target column. Empty -> metric 2 of a chart answer. |
| `rangeFields` | string |  | Comma list of range bound columns (upper ends, any order). Empty -> metrics 3.. of a chart answer. |
| `ranges` | string |  | Fixed range bounds when there are no range columns, e.g. '0.5, 0.7, 1'. |
| `maxField` | string |  | Optional column with the end of the scale; default = the largest of value, target and ranges. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `direction` | enum | `higherIsBetter` | Which range is poor (darkest): the lowest (higherIsBetter) or the highest. |
| `sharedScale` | boolean | `false` | String 'true': one scale for all rows with an axis; otherwise each row has its own scale. |
| `maxRows` | number | `20` | Stored as string: rows drawn (1..100). |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. point.x = the row label (raw), groups {}. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `dataLimit` | number | `1000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- Rows of very different size need the per-row scale (sharedScale off) - but then bar lengths are not comparable across rows.
- Without ranges the whole scale is one neutral band.

Minimal example:

```json
{
  "id": "bullet-1",
  "type": "bullet",
  "content": "Catch rate vs. target",
  "properties": {
    "queryName": "catchRates",
    "labelField": "tenant",
    "valueField": "catch_rate",
    "targetField": "target",
    "ranges": "0.5, 0.7, 1"
  }
}
```

## Calendar heatmap (`calendarheatmap`)

Calendar heatmap: one value per day over weeks, months or years (e.g. returns per day) - week columns, weekday rows (Monday on top), month labels and borders, a quantised single-hue colour scale with its legend. Up to 54 weeks are one strip, longer ranges one strip per calendar year (at most 3 years). Use chart for a trend line, heatmap for category x category.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Chart query: x with grain 'day' + one metric (empty fields take x and the first metric). Days without a row stay empty (outlined), 0 is a value (lowest class). Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Calendar` | Title (t:key allowed). Empty -> 'Calendar'. createNew sets 'Calendar'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `dateField` (required) | string |  | Date column. Empty -> x column of a chart answer. |
| `valueField` (required) | string |  | Value column. Empty -> first metric of a chart answer. |
| `agg` | enum | `sum` | How several rows of one mark (day / country) fold. 'count' counts rows and needs no value column. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `colorSteps` | number | `5` | Stored as string: 3..9 colour classes of equal width from min(0, smallest) to the largest value. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. point.x = the raw x value of the clicked day (chart query: local text yyyy-MM-ddT00:00:00), groups {}. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `dataLimit` | number | `5000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- Without a time zone in the chart query the database's zone forms the days - set timeZone (e.g. 'Europe/Paris') in the chart spec.
- The scale starts at 0 (or the most negative value): a single outlier day pushes all other days into the lowest classes - raise colorSteps or cap in SQL.
- Rows of the same day are summed by default; for averages per day set agg 'avg'.

Minimal example:

```json
{
  "id": "cal-1",
  "type": "calendarheatmap",
  "content": "Returns per day",
  "properties": {
    "queryName": "returnsPerDay",
    "dateField": "day",
    "valueField": "returns"
  }
}
```

## Gantt (`gantt`)

Gantt: start/end bars per row, rows grouped into lanes, a dashed line for now; a bar without an end is open (runs to now, lighter, open end). For order deadlines per team, marketing campaigns, job runs. Use statetimeline for state changes of one entity, eventtimeline for point events.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

Chart query: x = label, groupBy[0] = lane, metric 1 = min(start), metric 2 = max(end) (min/max are allowed on time fields). Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Deadlines` | Title (t:key allowed). Empty -> 'Gantt'. createNew sets 'Deadlines'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `labelField` (required) | string |  | Row label column. Empty -> x of a chart answer. |
| `startField` (required) | string |  | Start column. Empty -> metric 1 of a chart answer. |
| `endField` | string |  | End column. Empty -> metric 2 of a chart answer. |
| `laneField` | string |  | Lane column. Empty -> first group of a chart answer; none: no lanes. |
| `colorField` | string |  | Colour by this column (e.g. status); empty: by lane (or label). Legend from 2 to 12 values. |
| `showToday` | boolean | `true` | String; 'false' hides the line for now. |
| `maxRows` | number | `200` | Stored as string: rows drawn (1..1000). |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. point.x = the row label (raw), groups { <laneField>: lane } when a lane column is set; row = the source row. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `colorScheme` | enum | `stable` | Bar colour by value (same on every chart of the page) or by position. |
| `dataLimit` | number | `2000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- Times are read like every chart time: text without zone is local time of the browser.
- An end before the start is drawn as a zero-length bar at the start.

Minimal example:

```json
{
  "id": "gantt-1",
  "type": "gantt",
  "content": "Order deadlines",
  "properties": {
    "queryName": "orderDeadlines",
    "labelField": "order_id",
    "startField": "opened_at",
    "endField": "deadline",
    "laneField": "team"
  }
}
```

## Horizon (`horizon`)

Horizon chart: many series (tenants, rules, products) as compact bands of one row each - the dense form for a wall screen. Each band folds the values into 2-4 layers (darker = further from the baseline), above the baseline blue, below red; baseline 0 or the series mean (deviation from normal). Shared scale (comparable) or per row (shape only). Use chart for few series.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

Series are aligned on the union of all times; missing points are gaps. Chart query: x = time, groupBy[0] = series, one metric (or several metrics without a split). Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Horizon` | Title (t:key allowed). Empty -> 'Horizon'. createNew sets 'Horizon'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `timeField` (required) | string |  | Time column. Empty -> x of a chart answer. |
| `seriesField` | string |  | Series column. Empty -> first group of a chart answer; none: wide. |
| `valueFields` (required) | string |  | Comma list; long: the first; wide: each a band. Empty -> metric(s) of a chart answer. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `bands` | enum | `3` | Layers per band. |
| `baseline` | enum | `zero` | 'mean' = deviation from each series' own mean (red = below usual). |
| `scale` | enum | `shared` | 'shared' = the same layer size for all rows; 'row' = each row its own (compare shapes, not sizes). |
| `sort` | enum |  | Row order: query order, name, largest deviation, last value. |
| `rowHeight` | number | `28` | Stored as string: row height in px (12..80); shrinks to fit the tile. |
| `maxSeries` | number | `40` | Stored as string: series drawn (1..200), the rest named in a notice. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. A click emits point.x = the raw time nearest to the pointer, groups { <seriesField>: series of the row } (wide: {}). 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `dataLimit` | number | `10000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- With baseline 'zero' and only positive values only blue appears - use 'mean' to see deviations.
- Shared scale: one loud series flattens all others; use scale 'row' or sort by max.

Minimal example:

```json
{
  "id": "hz-1",
  "type": "horizon",
  "content": "Returns per tenant",
  "properties": {
    "queryName": "returnsPerTenantHour",
    "timeField": "hour",
    "seriesField": "tenant",
    "valueFields": "returns"
  }
}
```

## Partition (`partition`)

Partition (icicle): a 2-4 level hierarchy as columns from left (top level) to right; the height of a block = its share of the open branch. Labels have room (unlike the sunburst). Same zoom, breadcrumb and click as sunburst.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

One row per path is enough (GROUP BY the level columns). Chart query: x = level 1, groupBy (1-3) = deeper levels, one metric. Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Partition` | Title (t:key allowed). Empty -> 'Partition'. createNew sets 'Partition'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `levelFields` (required) | string |  | Comma list of 2-4 level columns, top level first (e.g. 'country,region,product'). Empty -> x then the group columns of a chart answer. |
| `valueField` | string |  | Numeric value summed per path; values <= 0 are skipped (counted in a notice). Empty -> first metric of a chart answer, without one: count of rows. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. A click on a branch opens it (zoom, breadcrumb back); only a LEAF click (or the breadcrumb button for the open branch) emits: point.x = first-level value, groups = { <level column>: value } for the deeper levels of the node (= a chart query's x + groupBy). The 'Other' bundle never emits. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `colorScheme` | enum | `stable` | Top-level colour: 'stable' = by value, the same top-level value keeps its colour on every chart of the page; 'position' = palette order. Deeper levels are lighter tints of their top-level colour. |
| `dataLimit` | number | `5000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- More than 4 level columns: only the first 4 are drawn (notice).
- Negative or zero values are skipped - a share needs a positive value.
- Empty level values are shown as '–'.

Minimal example:

```json
{
  "id": "partition-1",
  "type": "partition",
  "content": "Revenue by path",
  "properties": {
    "queryName": "revenueByPath",
    "levelFields": "country,category,product",
    "valueField": "revenue"
  }
}
```

## Radar (`radar`)

Radar (spider) chart comparing the profile of up to 8 series across up to 12 shared attributes on one radial scale (e.g. an order's quality dimensions vs. the peer average). Use chart for trends/comparisons on an x axis, parcoords for many rows across numeric dimensions, heatmap for category x category magnitudes.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

WIDE: rows {dimension:'Durability', this_product:0.8, category_avg:0.4} with axisField='dimension', valueFields='this_product,category_avg'. LONG: rows {dimension, series, value} with axisField='dimension', seriesField='series', valueFields='value'. Several rows per (axis, series) are averaged; a missing value counts as 0 (polygons stay closed). Axis order = first appearance in the data. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Radar` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Radar'. createNew sets 'Radar'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `axisField` (required) | string |  | Column providing the axis labels. Empty -> 'feature' (sample column). Max 12 axes (first appearance), more are dropped with a notice. |
| `valueFields` (required) | string |  | Comma list of numeric columns. Wide format: each is one area (max 8, by list order; colour = list position). Long format: only the first entry is used as value. Empty -> 'product_a,product_b' (sample columns). |
| `seriesField` | string |  | Optional. When set, switches to LONG format: rows are grouped by this column into areas; the 8 most frequent series are kept, colours by alphabetical order; the rest is dropped with a notice (no 'Other'). |
| `dataLimit` | number | `1000` | Stored as string (e.g. '1000'), parsed with parseInt; unparsable -> 1000. Row limit of the own query only. |
| `seriesLabels` | json-object |  | Optional JSON object: value column (wide mode) or series value (seriesField mode) -> label shown in legend, tooltip and table; 't:key' allowed. Without an entry a value column shows its field label (translation field.<name>, else the prettified name, 'line_a' -> 'Line a'); a series value shows as is. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `emptyText` | string |  | Text shown when the query returns no rows; t:key allowed. Empty -> 'No data'. Not in the properties panel. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. axisField -> 'feature', valueFields -> 'product_a,product_b'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- All series share ONE radial scale starting at 0: put dimensions on a comparable scale (e.g. 0..1 or percentiles) in SQL, otherwise one large dimension flattens the rest.
- With seriesField set, only the first column of valueFields is used; additional columns are silently ignored.
- Long mode keeps the 8 MOST FREQUENT series (by row count), not the first 8.
- Own query is sent even if ${order_id} has no value yet (empty substitution) - guard with a named page query or quoted placeholders.

Minimal example:

```json
{
  "id": "radar-1",
  "type": "radar",
  "content": "Quality profile",
  "properties": {
    "queryName": "productRatingProfile",
    "axisField": "dimension",
    "valueFields": "this_product,category_avg"
  }
}
```

## Sparkline (`sparkline`)

Word-sized trend line (48 px, no axes, no frame title) of ONE value series with the latest value shown large; optional rising/falling status colour. Use sparkline inside dense KPI rows; bignumber when the headline value with delta matters most, chart when axes and exact comparisons are needed.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Without xField the query row order is used. The current value = last point (compact format). NOT rendered in ChartFrame: no title, legend or table toggle; errors/'No data' appear inline. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Sparkline` | Set by createNew ('Sparkline') but NOT rendered. Use 'label' for visible text. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `valueField` (required) | string |  | Numeric column. Empty -> 'value' (sample column). |
| `xField` | string |  | Optional sort column; sorting is numeric if all values are numbers, else by date if all parse, else alphabetical. Rows with null x are dropped. |
| `label` | string |  | Small caption above the current value; t:key allowed. Empty -> none. |
| `showValue` | boolean | `true` | Anything but 'false' shows the last value (createNew 'true'). |
| `trendColor` | boolean | `false` | String 'true': line green when last >= first, red otherwise (createNew 'false'). |
| `dataLimit` | number | `500` | Stored as string (e.g. '500'), parsed with parseInt; unparsable -> 500. Also a drawing limit (named queries too): thinned evenly, the last point is always kept. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- content is not displayed; put the caption into 'label'.
- Needs at least 2 numeric points, otherwise 'No data'.
- trendColor treats rising as good - for metrics where rising is bad (error rate) leave it off.
- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. valueField -> 'value'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.

Minimal example:

```json
{
  "id": "sparkline-1",
  "type": "sparkline",
  "properties": {
    "queryName": "dailyCaseCounts",
    "valueField": "order_count",
    "xField": "day",
    "label": "Orders, 30 days"
  }
}
```

## Sunburst (`sunburst`)

Sunburst: a 2-4 level hierarchy (country -> region -> product) as rings around the open branch; angle = share of the value. Click opens a branch, the centre and the breadcrumb go back. At most 24 children per node (rest 'Other (n)'). Use partition for long labels, treemap for one level.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

One row per path is enough (GROUP BY the level columns). Chart query: x = level 1, groupBy (1-3) = deeper levels, one metric. Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Sunburst` | Title (t:key allowed). Empty -> 'Sunburst'. createNew sets 'Sunburst'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `levelFields` (required) | string |  | Comma list of 2-4 level columns, top level first (e.g. 'country,region,product'). Empty -> x then the group columns of a chart answer. |
| `valueField` | string |  | Numeric value summed per path; values <= 0 are skipped (counted in a notice). Empty -> first metric of a chart answer, without one: count of rows. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. A click on a branch opens it (zoom, breadcrumb back); only a LEAF click (or the breadcrumb button for the open branch) emits: point.x = first-level value, groups = { <level column>: value } for the deeper levels of the node (= a chart query's x + groupBy). The 'Other' bundle never emits. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `colorScheme` | enum | `stable` | Top-level colour: 'stable' = by value, the same top-level value keeps its colour on every chart of the page; 'position' = palette order. Deeper levels are lighter tints of their top-level colour. |
| `dataLimit` | number | `5000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- More than 4 level columns: only the first 4 are drawn (notice).
- Negative or zero values are skipped - a share needs a positive value.
- Empty level values are shown as '–'.

Minimal example:

```json
{
  "id": "sunburst-1",
  "type": "sunburst",
  "content": "Revenue by path",
  "properties": {
    "queryName": "revenueByPath",
    "levelFields": "country,region,product",
    "valueField": "revenue"
  }
}
```

## Time-series table (`timeseriestable`)

Time-series table: one row per entity (customer, tenant, product) with the current value, a sparkline of the range and the change against the previous point, the first point or a comparison column; optional direction colour of the change (always with an arrow) and an alert threshold on the current value; sortable by header click. Without an entity column every value column is one row (KPI table).

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``.

Chart query: x (time grain) + groupBy[0] = entity + metric(s); with a comparison offset (output actual) the compare column <id>__prev_<k> is used automatically. current = last point of the entity, change = current - compared, change % = change / \|compared\|. Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Time series` | Title (t:key allowed). Empty -> 'Time series'. createNew sets 'Time series'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `entityField` | string |  | Row column. Empty -> first group column of a chart answer; none: wide mode. |
| `timeField` (required) | string |  | Time column. Empty -> x of a chart answer. |
| `valueFields` (required) | string |  | Comma list. Empty -> first metric (long) or all metrics (wide) of a chart answer. |
| `agg` | enum | `sum` | How several rows of one mark (day / country) fold. 'count' counts rows and needs no value column. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `compare` | enum |  | '' = comparison column if the chart answer has one, else previous; 'previous' = the point before the last; 'first' = the first point of the range; 'column' = compareField of the last row. |
| `compareField` | string |  | Comparison column for compare 'column' (e.g. returns__prev_1w). |
| `changeAs` | enum | `percent` | Change column as relative % or as difference. |
| `colorRule` | enum | `none` | Colour of the change: upBad = increase red / decrease green (error counts), upGood the other way round. Arrows show the direction in every case. |
| `alertAbove` | number |  | Stored as string: current values above it get a warning icon and the critical tone. |
| `maxRows` | number | `50` | Stored as string: rows shown (1..500), the rest named in a notice. |
| `sortBy` | enum | `current` | Initial sort (the reader can re-sort by header click). |
| `sortDir` | enum | `desc` | Initial sort direction. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. A row click (or Enter) emits point.x = the entity's last raw time, groups { <entityField>: entity } (wide: {} and series = the column). 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `dataLimit` | number | `5000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- The change compares POINTS, not calendar periods: with gaps 'previous' may be days apart - use a chart query with fill 'zero' or a comparison offset.
- change % is empty when the compared value is 0.

Minimal example:

```json
{
  "id": "ts-1",
  "type": "timeseriestable",
  "content": "Customer trends",
  "properties": {
    "queryName": "returnsPerCustomerDay",
    "entityField": "customer",
    "timeField": "day",
    "valueFields": "returns"
  }
}
```

## Treemap (`treemap`)

Treemap of shares of a whole: one tile per row sized by a positive value, optionally nested in up to three group levels (e.g. order volume by customer within region within country) and coloured by a second value. Use treemap for part-to-whole with many items; chart (pie/bar) for few categories, sankey for flows.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``, ``, ``.

One row per tile (aggregate in SQL; duplicate labels are separate tiles). Rows with value <= 0 or non-numeric are skipped with a notice. Data paths in priority order: 1) queryName = named page query (layout.queries[].name); if the name is set but not defined on the page the widget silently falls back to path 2. 2) component.dataset (dataset id, top level) + properties.query (own SQL, POST /api/datasets/{id}/query with limit=dataLimit). Own SQL resolves {{...}} bindings first, then ${field} from the row in window[listenTo \|\| 'capiscoSelectedRow'], ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}; substituted values are SQL-quoted automatically (numbers bare) unless the placeholder is already inside quotes. Unresolved placeholders become empty and the SQL is still sent (no waiting for a selection). The own query reloads on row-selected (only if the resolved SQL changed) and is forced on appbuilder-filters-changed / appbuilder-data-changed; it does NOT react to appbuilder-input-changed. In view mode with neither path configured the widget shows 'No data source configured'. In the builder (edit mode) with no rows it draws built-in sample data. With a named page query, dataLimit is NOT sent (the page query has its own limit). Rendered inside the shared ChartFrame: title from content (t:key allowed), an automatic subtitle, a legend only from 2 series on, a Table/Chart toggle button (table twin with the drawn values), a truncation note below the chart, and while reloading the previous drawing stays dimmed.

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `Treemap` | Title shown in the chart frame. Accepts a t:key (resolveI18n). Empty -> 'Treemap'. createNew sets 'Treemap'. |
| `query` | string |  | Own SQL (used only without a valid queryName; needs component.dataset). Placeholders: {{...}} bindings, ${field} of the listenTo row, ${param.x}, ${filter.x}, ${input.x}, ${user.language}, ${user.username}, ${t:key}. |
| `labelField` (required) | string |  | Caption column. Empty -> 'name'. |
| `valueField` (required) | string |  | Positive numeric column. Empty -> 'value' (sample column). |
| `groupField` | string |  | Optional group column, or a comma list of up to three (outermost first, e.g. 'site,line'): the tiles nest per level. The top level gets categorical colours (max 8 by sum, rest 'Other'); without a group one hue, sequential by value. Each top-level group names itself in a bold header line of its top-left tile (when that tile is at least 40px wide) and every group border has a wider gap, also with colorField. Tooltip and table show every level. |
| `dataLimit` | number | `100` | Stored as string (e.g. '100'), parsed with parseInt; unparsable -> 100. Also the tile limit (named queries too): the largest tiles by value are kept, with a notice. |
| `colorField` | string |  | Optional numeric column: colours the tiles on a sequential scale (min..max, no value = grey) instead of by group; the area stays valueField. Set it to valueField to colour by size with groups. Legend shows min/mid/max. |
| `chartHeight` | number | `280` | Drawing height in px (min 80) while the tile has no fixed height (height 'auto' grows with its content); a tile with a fixed height is filled instead. |
| `queryName` | string |  | Name of a named page query (layout.queries[].name). Takes precedence over dataset+query. Not set by createNew; empty = use own query. |
| `dataset` | string |  | Dataset id (as string, e.g. '5') for the widget's own query. Only used when queryName is empty or unknown. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable holding the selected row used for ${field} placeholders in the own query. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |
| `colorMap` | json-object |  | Optional JSON object: category value -> fixed colour, a status token (good, warning, serious, critical) or a CSS colour, e.g. {"Bearing":"critical","Planned":"#526984"}. Values without an entry keep their palette slot. |

**Events:** emits none; listens to `row-selected (own-query path: reload if resolved SQL changed)`, `appbuilder-filters-changed (own-query path: forced reload)`, `appbuilder-data-changed (own-query path: forced reload)`.

**Pitfalls:**

- Empty field properties do NOT mean 'off': the code falls back to the column names of its built-in sample data (e.g. labelField -> 'name', valueField -> 'value'). In view mode those columns usually do not exist, so the widget renders 'No data'/'No usable values'. Always set the fields.
- With the own query, dataLimit (default 100) is also the SQL limit: without ORDER BY value DESC you get an arbitrary 100 rows, not the largest.
- Negative or zero values cannot be drawn and are skipped.

Minimal example:

```json
{
  "id": "treemap-1",
  "type": "treemap",
  "content": "Orders by customer",
  "properties": {
    "queryName": "ordersByCustomer",
    "labelField": "customer_name",
    "valueField": "order_count"
  }
}
```

## World map by value (`choropleth`)

World map by value (choropleth): every country with a value is filled from a quantised single-hue scale, others stay neutral land. Offline outlines (bundled Natural Earth 1:50m, public domain; no map tiles). Sections world, Europe or fitted to the countries with data. mapLevel 'regions': the first-level regions of one country (states, provinces, prefectures; Natural Earth admin-1, public domain, one lazy file per country, same origin). Use geomap for points (lat/lon), countrycontext for the countries of one record.

**Data:** a page query (property `queryName`), many rows. Columns: ``, ``.

Codes without an outline are listed in a notice, never guessed; empty/0/N/A codes are ignored. Chart query: x = country column + one metric. Data paths: 1) queryName = named page query (SQL or kind 'chart'); for a chart query the widget also reads the answer's column roles (x, group, metric, compare) and, where a field property is empty, takes the column of the matching role - the builder writes the fields explicitly anyway; the column label names the value and the column format formats it unless valueFormat is set. 2) component.dataset + properties.query (own SQL, limit dataLimit, ${field} placeholders from window[listenTo \|\| 'capiscoSelectedRow'], reload on row-selected / appbuilder-filters-changed / appbuilder-data-changed). In the editor without rows built-in sample data is drawn (invented). Rendered in the shared ChartFrame: title from content (t:key), subtitle, table twin toggle, notes under the chart, export menu (PNG/CSV/Excel) unless exportMenu='false'. Regions: values that match no region of the country are listed in a notice (chartType 'regionmap' in the point event).

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `content` | string | `World map` | Title (t:key allowed). Empty -> 'World map'. createNew sets 'World map'. |
| `query` | string |  | Own SQL (only without queryName; needs component.dataset). Placeholders ${field}, ${param.x}, ${filter.x}, ${input.x}, {{...}}. |
| `mapLevel` | enum | `countries` | 'countries' = world map of countries (countryField). 'regions' = first-level regions of one country (regionField + regionCountry); the map frames the country's main body (e.g. mainland France) and corrects the width by cos(latitude). The builder writes 'regions' for its type regionmap. |
| `countryField` (required) | string |  | Country code column. Empty -> x column of a chart answer. |
| `regionField` | string |  | regions: region column: ISO 3166-2 code (US-CA), its suffix (CA), HASC (US.CA) or a name (the local or English name, or one of the translations the bundled geodata carries; case-insensitive). Ambiguous aliases are not used. Empty -> the chart answer's x column. |
| `regionCountry` | string |  | regions: ISO 3166-1 alpha-2 country (US, FR ...). Empty -> the most frequent prefix of ISO 3166-2 codes in the data (US-CA -> US); without prefixes the widget asks for it. Unknown country -> error notice. |
| `valueField` (required) | string |  | Value column. Empty -> first metric of a chart answer; without: count of rows. |
| `agg` | enum | `sum` | How several rows of one mark (day / country) fold. 'count' counts rows and needs no value column. |
| `valueFormat` | string |  | Number format of the values: integer \| decimal[:N] \| percent[:N] (share 0..1) \| percent_raw \| compact \| delta \| currency:CCC[:N] \| duration:ms\|s \| profile:<id>. Empty = the chart query column format, else plain numbers. |
| `region` | enum | `world` | Map section: world (without Antarctica), Europe, or fitted to the countries with values. |
| `colorSteps` | number | `5` | Stored as string: 3..9 colour classes. |
| `pointClick` | enum |  | Click on a mark emits the page event appbuilder-chart-point (detail v1, same contract as the chart widget): '' = nothing; 'drill' = the drill host shows the rows behind the point (chart page query); 'select' = also announceSelection(row + groups) = cross filter; 'param' = also writes point.x into page parameter pointParam. point.x = the raw code of the clicked country (regions: the raw region value) (as in the first row), groups {}. 'crossfilter' = the clicked value(s) become page cross-filters (cf.<field>; same value again removes them; Alt+click sends the same point as 'drill' instead). With the page setting crossFilter 'on', '' behaves as 'crossfilter' unless crossFilterEmit is 'off'; without it 'crossfilter' does nothing. |
| `exportMenu` | boolean | `true` | String; default ON for this widget (any value but 'false'): download button with Image (PNG of the drawing with title/legend, theme colours), Data (CSV ';' + BOM) and Data (Excel) of the table twin values (numbers raw). |
| `dataLimit` | number | `5000` | Stored as string; row limit of the own query only (a page query has its own limit). |
| `queryName` | string |  | Named page query (layout.queries[].name), SQL or kind 'chart'. Takes precedence over dataset+query. Not set by createNew. |
| `dataset` | string |  | Dataset id (string) for the own query; only used without a valid queryName. Not set by createNew. |
| `listenTo` | string | `capiscoSelectedRow` | Window variable with the selected row for ${field} placeholders of the own query. |
| `emptyText` | string |  | Text when there are no rows (t:key allowed). Not in the panel. |
| `pointParam` | string |  | Page parameter written by pointClick 'param'. |
| `showSummary` | boolean | `false` | true/'true' prints the automatic summary line under the title (field names, counts, totals, e.g. 'n = 120 · Total 4,500'). Default off: the same text is the tooltip of the title and the values stay reachable in the Table view. Panel: 'Summary line under the title' below the title field. |
| `palette` | string |  | Own palette of the widget: a name (blue, green, teal, red, orange, purple, grey, accent = the first colour of the page palette), one colour (#b42318) or a comma separated list of colours. Every form sets the sequential colour ramp; a list of two or more also replaces the category colours. |

**Events:** emits `appbuilder-chart-point (only with pointClick set): detail { version: 1, componentId, pageId, queryName, intent, point: { x, groups } (= body.point of POST /pages/{id}/chart/drill), series, value, row, chartType 'choropleth' \| 'regionmap' }`; listens to `row-selected (own-query path)`, `appbuilder-filters-changed (own-query path)`, `appbuilder-data-changed (own-query path)`.

**Pitfalls:**

- Small countries (e.g. Liechtenstein, Monaco) may have no outline at 1:50m - they appear in the 'no outline' notice.
- Kosovo is XK / KOS (no numeric code).

Minimal example:

```json
{
  "id": "map-1",
  "type": "choropleth",
  "content": "Orders by country",
  "properties": {
    "queryName": "ordersByCountry",
    "countryField": "customer_country",
    "valueField": "orders"
  }
}
```
