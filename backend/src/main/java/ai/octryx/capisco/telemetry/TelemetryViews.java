package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Param;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Rows;
import ai.octryx.capisco.moduleapi.telemetry.Telemetry.*;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

import static ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType.*;

/** The telemetry a page can bind, one provider per shape: logs, traces (with the service map) and metrics. */
@Configuration
public class TelemetryViews {

    private static final Clock CLOCK = Clock.systemUTC();
    private static final List<Column> LOG = List.of(new Column("time", timestamp, "Time"),
            new Column("severity", string, "Severity"), new Column("service", string, "Service"),
            new Column("body", string, "Message"), new Column("trace_id", string, "Trace"),
            new Column("span_id", string, "Span"), new Column("host", string, "Host"),
            new Column("attributes", json, "Attributes"), new Column("resource", json, "Resource"));

    private static final List<Column> FACET = List.of(new Column("field", string, "Field"), new Column("value", string, "Value"),
            new Column("count", number, "Count"));
    private static final List<Column> TRACE = List.of(new Column("trace_id", string, "Trace"),
            new Column("time", timestamp, "Start"), new Column("service", string, "Service"),
            new Column("name", string, "Operation"), new Column("duration_ms", number, "Duration (ms)"),
            new Column("spans", number, "Spans"), new Column("errors", number, "Errors"),
            new Column("span_id", string, "Span"), new Column("parent_span_id", string, "Parent"),
            new Column("offset_ms", number, "Offset (ms)"), new Column("status", string, "Status"),
            new Column("status_message", string, "Status message"), new Column("kind", string, "Kind"),
            new Column("attributes", json, "Attributes"), new Column("resource", json, "Resource"),
            new Column("source", string, "From"), new Column("target", string, "To"),
            new Column("calls", number, "Calls"), new Column("error_rate", number, "Error rate (%)"),
            new Column("p95_ms", number, "p95 (ms)"), new Column("target_status", string, "Status of the called service"),
            new Column("p50_ms", number, "Median (ms)"), new Column("per_second", number, "Calls per second"));
    private static final List<Column> METRIC = List.of(new Column("time", timestamp, "Time"),
            new Column("name", string, "Metric"), new Column("service", string, "Service"),
            new Column("series", string, "Series"), new Column("value", number, "Value"), new Column("unit", string, "Unit"));

    @Bean TelemetryProvider telemetryLogs(TelemetrySources s) {
        List<Column> columns = new ArrayList<>(LOG);
        columns.addAll(FACET);
        return new TelemetryProvider("telemetry.logs", "Telemetry: logs",
                "Log lines of a source (view lines), the top values per field (facets), the volume per time bucket "
                        + "(histogram) or the lines around one line (context).", columns,
                List.of(new Param("view", false, "View", List.of("lines", "facets", "histogram", "context"), 10),
                        new Param("traceId", false, "Trace", null, 64), new Param("since", false, "Only lines after (live)", null, 40),
                        new Param("fields", false, "Facet fields (e.g. severity,service,attr.http.route)", null, 600),
                        new Param("top", false, "Values per field", null, 3), new Param("step", false, "Bucket (e.g. 1m)", null, 10),
                        new Param("at", false, "Context: moment", null, 40), new Param("service", false, "Context: service", null, 200),
                        new Param("before", false, "Context: lines before", null, 3), new Param("after", false, "Context: lines after", null, 3)),
                true, true, (r, p, limit) -> switch (p.getOrDefault("view", "lines")) {
                    case "facets" -> facets(r, p, limit);
                    case "histogram" -> histogram(r, p, limit);
                    case "context" -> context(r, p);
                    default -> lines(r, p, limit);
                }, s);
    }

    @Bean TelemetryProvider telemetryTraces(TelemetrySources s) {
        return new TelemetryProvider("telemetry.traces", "Telemetry: traces",
                "Traces by their root span (view list), the spans of one trace (trace), the calls between services "
                        + "(edges, for the graph widget) or calls, errors and latency per service over time (rates).", TRACE,
                List.of(new Param("view", false, "View", List.of("list", "trace", "edges", "rates"), 10),
                        new Param("traceId", false, "Trace", null, 64), new Param("minDurationMs", false, "At least (ms)", null, 9),
                        new Param("step", false, "Bucket (e.g. 1m)", null, 10)),
                true, true, (r, p, limit) -> switch (p.getOrDefault("view", "list")) {
                    case "trace" -> trace(r, p);
                    case "edges" -> edges(r, p, limit);
                    case "rates" -> rates(r, p, limit);
                    default -> traces(r, p, limit);
                }, s);
    }

    @Bean TelemetryProvider telemetryMetrics(TelemetrySources s) {
        return new TelemetryProvider("telemetry.metrics", "Telemetry: metrics",
                "A metric per time bucket and series (view series) or the names of the metrics (names).", METRIC,
                List.of(new Param("view", false, "View", List.of("series", "names"), 10),
                        new Param("name", false, "Metric", null, 200),
                        new Param("aggregation", false, "Aggregation", List.of("avg", "sum", "min", "max", "rate"), 4),
                        new Param("step", false, "Bucket (e.g. 1m)", null, 10),
                        new Param("groupBy", false, "Also by (e.g. attr.outcome)", null, 300)),
                true, true, TelemetryViews::metrics, s);
    }

    private static Rows lines(TelemetryReader r, Map<String, String> p, int limit) {
        Page<LogLine> page = r.logs(TelemetryParams.query(p, limit, CLOCK.instant()));
        return new Rows(page.rows().stream().map(TelemetryViews::log).toList(), page.more(), "Log lines");
    }

    private static Rows facets(TelemetryReader r, Map<String, String> p, int limit) {
        List<String> fields = TelemetryParams.list(p.getOrDefault("fields", "severity,service"));
        Long top = TelemetryParams.number(p.get("top"));
        var rows = r.logFacets(TelemetryParams.query(p, limit, CLOCK.instant()), fields, top == null ? 10 : top.intValue())
                .stream().map(f -> row("field", f.field(), "value", f.value(), "count", f.count())).toList();
        return new Rows(rows, false, "Facets");
    }

    private static Rows histogram(TelemetryReader r, Map<String, String> p, int limit) {
        TelemetryQuery q = TelemetryParams.query(p, limit, CLOCK.instant());
        Duration step = TelemetryParams.step(p.get("step"), TelemetryParams.autoStep(q.from(), q.to()));
        var rows = r.logHistogram(q, step).stream()
                .map(b -> row("time", b.start().toString(), "severity", b.severity(), "count", b.count())).toList();
        return new Rows(rows, false, "Per " + step.toSeconds() + " s");
    }

    private static Rows context(TelemetryReader r, Map<String, String> p) {
        Instant at = TelemetryParams.time(p.get("at"), null, CLOCK.instant());
        if (at == null) throw new IllegalArgumentException("The context needs the moment (at).");
        Long before = TelemetryParams.number(p.get("before")), after = TelemetryParams.number(p.get("after"));
        var lines = r.logContext(p.get("service"), at, before == null ? 20 : before.intValue(), after == null ? 20 : after.intValue());
        return new Rows(lines.stream().map(TelemetryViews::log).toList(), false, "Context");
    }

    private static Rows traces(TelemetryReader r, Map<String, String> p, int limit) {
        Page<TraceSummary> page = r.traces(TelemetryParams.query(p, limit, CLOCK.instant()));
        var rows = page.rows().stream().map(t -> row("trace_id", t.traceId(), "time", t.start().toString(),
                "service", t.rootService(), "name", t.rootName(), "duration_ms", round(t.durationMs()),
                "spans", t.spans(), "errors", t.errors())).toList();
        return new Rows(rows, page.more(), "Traces");
    }

    private static Rows trace(TelemetryReader r, Map<String, String> p) {
        String id = p.get("traceId");
        if (id == null || id.isBlank()) throw new IllegalArgumentException("Name the trace (traceId).");
        Instant now = CLOCK.instant();
        Instant to = TelemetryParams.time(p.get("to"), now, now);
        Instant from = TelemetryParams.time(p.get("from"), to.minus(Duration.ofDays(1)), now);
        List<Span> spans = r.trace(id, from, to);
        Instant start = spans.stream().map(Span::start).min(Comparator.naturalOrder()).orElse(now);
        var rows = spans.stream().map(x -> row("span_id", x.spanId(), "parent_span_id", x.parentSpanId(),
                "service", x.service(), "name", x.name(), "time", x.start().toString(),
                "offset_ms", Duration.between(start, x.start()).toNanos() / 1e6, "duration_ms", round(x.durationMs()),
                "status", x.status(), "status_message", x.statusMessage(), "kind", x.kind(), "trace_id", x.traceId(),
                "attributes", x.attributes(), "resource", x.resource())).toList();
        return new Rows(rows, false, spans.size() + " spans");
    }

    private static Rows edges(TelemetryReader r, Map<String, String> p, int limit) {
        var rows = r.serviceEdges(TelemetryParams.query(p, limit, CLOCK.instant())).stream().map(e -> {
            double rate = e.calls() == 0 ? 0 : 100.0 * e.errors() / e.calls();
            return row("source", e.source(), "target", e.target(), "calls", e.calls(), "errors", e.errors(),
                    "error_rate", round(rate), "p95_ms", round(e.p95Ms()),
                    "status", rate >= 5 ? "critical" : rate > 0 ? "warning" : "ok",
                    "target_status", rate >= 5 ? "critical" : rate > 0 ? "warning" : "ok");
        }).toList();
        return new Rows(rows, false, "Service edges");
    }

    private static Rows rates(TelemetryReader r, Map<String, String> p, int limit) {
        TelemetryQuery q = TelemetryParams.query(p, limit, CLOCK.instant());
        Duration step = TelemetryParams.step(p.get("step"), TelemetryParams.autoStep(q.from(), q.to()));
        double seconds = Math.max(1, step.toSeconds());
        var rows = r.spanStats(q, step).stream().map(x -> row("time", x.start().toString(), "service", x.service(),
                "calls", x.calls(), "errors", x.errors(), "per_second", round(x.calls() / seconds),
                "error_rate", round(x.calls() == 0 ? 0 : 100.0 * x.errors() / x.calls()),
                "p50_ms", round(x.p50Ms()), "p95_ms", round(x.p95Ms()))).toList();
        return new Rows(rows, false, "Per " + step.toSeconds() + " s");
    }

    private static Rows metrics(TelemetryReader r, Map<String, String> p, int limit) {
        TelemetryQuery q = TelemetryParams.query(p, limit, CLOCK.instant());
        String name = p.get("name");
        if ("names".equals(p.get("view")) || name == null || name.isBlank()) {
            return new Rows(r.metricNames(q).stream().map(n -> row("name", n)).toList(), false, "Metric names");
        }
        Duration step = TelemetryParams.step(p.get("step"), TelemetryParams.autoStep(q.from(), q.to()));
        var rows = r.metric(q, name, p.getOrDefault("aggregation", "avg"), step, TelemetryParams.list(p.get("groupBy")))
                .stream().map(m -> {
                    List<String> parts = new ArrayList<>();
                    if (!m.service().isEmpty()) parts.add(m.service());
                    parts.addAll(m.attributes().values());
                    return row("time", m.time().toString(), "name", m.name(), "service", m.service(),
                            "series", parts.isEmpty() ? m.name() : String.join(" / ", parts), "value", m.value(), "unit", m.unit());
                }).toList();
        return new Rows(rows, false, name);
    }

    static Map<String, Object> log(LogLine l) {
        return row("time", l.time().toString(), "severity", l.severity(), "service", l.service(), "body", l.body(),
                "trace_id", l.traceId(), "span_id", l.spanId(), "host", l.resource().getOrDefault("host.name", ""),
                "attributes", l.attributes(), "resource", l.resource());
    }

    static Map<String, Object> row(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) out.put((String) kv[i], kv[i + 1]);
        return out;
    }

    private static double round(double v) {
        return Math.round(v * 100) / 100.0;
    }
}
