# Telemetry and monitoring

Capisco reads logs, traces and metrics and shows them on ordinary App Builder pages: search log lines, follow a
request through its spans, watch request rates and latency per service and start a workflow from an error line. The
widgets know four shapes, never the source, so the same page works on ClickHouse with the OpenTelemetry tables
(ClickStack) or on any source a module adds.

![An operations overview: values, time series with a shared crosshair, service map and errors](images/telemetry/overview.webp)

## Shapes

| Shape | One row is | Roles (columns) |
| --- | --- | --- |
| Logs | a log line | time, severity, service, body, traceId, spanId, attributes, resource |
| Spans | one span of a trace | time, traceId, spanId, parentSpanId, service, name, duration, status, statusMessage, kind, attributes, resource |
| Metrics | a metric point | time, name, service, value, unit, attributes, resource |

Service edges (who calls whom) and rates (calls, errors and latency per service) are computed from spans.

## Sources

- **Datasets** (core): any dataset whose table has one of the shapes, typically ClickHouse with the tables of the
  OpenTelemetry ClickHouse exporter (`otel_logs`, `otel_traces`, `otel_metrics_gauge`, `otel_metrics_sum`). Every read
  goes through the dataset query path, so the dataset's access list, the data source's tenant rule, row-level rules,
  limits and the query monitor apply as for any other query.
- **Modules**: a connector that implements `TelemetryConnector` answers the same shapes from its own query language
  (a Prometheus, Loki, Tempo or Elasticsearch/OpenSearch module). Pages name it as `connector:<target>`. See the
  [Module guide](modules.md).

## Set up a dataset

1. Register the data source and, for several tenants, its tenant column ([Data](data.md)). For the OpenTelemetry
   tables a materialised column `TenantId` from `ResourceAttributes['tenant.id']` works well.
2. Create a dataset per table and give the reading groups access.
3. Edit the dataset, step **Columns**, card **Telemetry**: choose the shape or press **Use OpenTelemetry columns**,
   check which column plays each role, set the unit of the duration column (spans) and list attributes to mask
   (they show `***` and cannot be filtered). **Save telemetry settings**.

![The telemetry card of a dataset](images/telemetry/dataset-settings.webp)

Administrators can do the same over `GET` and `PUT /api/datasets/{id}/telemetry`.

## Page queries

A telemetry widget reads a page query of a telemetry provider. The query's `source` param names the source
(`dataset:<name>` or `connector:<target>`) and is pinned: a viewer cannot point a published page at another source.

| Provider | Views (`view`) | Further params |
| --- | --- | --- |
| `telemetry.logs` | `lines`, `facets`, `histogram`, `context` | `q`, `include`, `exclude`, `traceId`, `since`, `fields`, `top`, `step`, `at`, `service`, `before`, `after` |
| `telemetry.traces` | `list`, `trace`, `edges`, `rates` | `traceId`, `minDurationMs`, `step` |
| `telemetry.metrics` | `series`, `names` | `name`, `aggregation` (avg, sum, min, max, rate), `step`, `groupBy` |

All take `from` and `to` (ISO, epoch milliseconds, `now` or relative like `-15m`) and filters as JSON
(`{"service":["payment"]}`). The widgets set view, window and filters themselves; a page query usually holds only
`source` and what the panel always needs, e.g. `{"view":"rates"}` or `{"name":"process.cpu.utilization"}`. Filters the
page query sets stay; the widget adds filters on other fields. The graph widget reads `telemetry.traces` with
`view: edges` for a service map (`source`, `target`, `calls`, `errors`, `error_rate`, `p95_ms`, `status`).

## Time range, refresh and filters of a page

Give the page **Time range & filters** (page settings). Every telemetry panel then follows it:

- the time range, with quick ranges, a custom from-to and **zoom out**;
- **drag across any time chart** (log volume, time series, trace points) to zoom the whole page into that range; the
  range is written into the address, so the link shows the same window;
- **auto refresh** reloads all panels;
- a header filter whose name (or `field`) is a telemetry field such as `service` or `severity` narrows every panel.

```json
{
  "time": { "name": "range", "defaultValue": "24h", "ranges": ["15m", "1h", "6h", "24h", "7d"] },
  "live": { "name": "live", "options": ["off", "15s", "30s", "1m", "5m"] },
  "filters": [{ "name": "service", "type": "select", "optionsQuery": "services", "valueField": "value", "allowAll": true }]
}
```

Page queries read by other widgets bind the same range with `${filter.range.from}` and `${filter.range.to}`.

![Dragging across a chart zoomed every panel into the same 90 minutes](images/telemetry/zoom.webp)

Without a page time range each panel shows its own range picker and live switch.

## Widgets

- **Log view** (`logview`): search line, log volume per severity, facets, a table with chosen columns and a side
  window per line with its fields, the lines around it, its trace and actions.
- **Trace view** (`traceview`): search line, trace durations over time as points (errors red), the list and one trace
  as a waterfall with the critical path, span details and the trace's log lines.
- **Time series** (`timeseries`): lines, areas or bars, stacked or not, a crosshair shared by every chart of the page,
  a legend as names or as a table with min, mean, max and last, units and thresholds.
- **Telemetry value** (`telemetrystat`): one number over the range with its trend and a threshold colour, e.g.
  `errors/calls` for the share of failed calls.

Properties and examples: [Widgets: Data](widgets-data.md#log-view-logview).

### Search language

| Typed | Means |
| --- | --- |
| `service:payment` | only this value (`level:` and `svc:` work as short names) |
| `-host:pay-1` | leave this value out |
| `attr.http.route:/checkout` | an attribute; `resource.<key>` for a resource attribute |
| `"timed out"` or `timeout` | text in the message (log view) or the operation name (trace view) |
| `duration>500ms` | traces of at least this duration (`us`, `ms`, `s`, `m`) |
| `trace:<id>` | lines of one trace |

The search runs on Enter. While typing, the line suggests fields and then their values with counts. A click on a facet
or on + / − in a side window writes the same tokens into the line.

![Suggestions for the values of a field](images/telemetry/search.webp)

### From a line to its trace and back

- Log view: `traceQueryName` (a `telemetry.traces` query of the page) adds the tab **Trace** to the side window;
  `traceLink` adds a link to a trace page (`/appbuilder/<page>/view?trace={trace_id}`).
- Trace view: `logQueryName` adds the tab **Logs of this trace**; with `traceId` bound to `${param.trace}` the widget
  shows that trace straight away.
- `lineActions` and `spanActions` start workflows with the line or span as `selectedRow`, like a page button; the
  answer of the workflow's response node is shown to the viewer.

![A log line with its trace in the side window](images/telemetry/logs.webp)

![Trace durations as points and one trace as a waterfall](images/telemetry/traces.webp)

## Tenants, rights and limits

- A source that cannot add the tenant condition refuses to read (fail closed). A user of one tenant sees only that
  tenant's lines, spans and points, also in facets, counts and the service map.
- Reading is read-only. Viewers can only run the page queries declared on the published page.
- One read covers at most 31 days and 5000 rows; a chart has at most 2000 buckets per series.
- Free query languages (SQL, LogQL, PromQL) stay with builders and administrators; viewers use the search line.

## Try it

The demo pack **Observability** (repository `capisco-demo-packs`) starts ClickHouse with generated OpenTelemetry data
of a fictional bookshop with two tenants, keeps it running live and installs an operations application with an
overview, logs, traces and a trace page.
