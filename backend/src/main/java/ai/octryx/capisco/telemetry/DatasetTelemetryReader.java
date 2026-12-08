package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.Telemetry.*;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryReader;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Telemetry from a dataset (ClickHouse with the OpenTelemetry tables, or any table mapped to a shape). Every statement
 * runs through the dataset query path, which checks the reader's access and adds the tenant condition; this class
 * only writes SELECTs over the dataset's relation.
 */
final class DatasetTelemetryReader implements TelemetryReader {

    /** Runs one SELECT of the dataset and returns at most {@code limit} rows, keyed by the lower-case aliases. */
    interface Runner {
        List<Map<String, Object>> run(String sql, int limit);
    }

    private final String relation;
    private final TelemetrySettings settings;
    private final TelemetrySql sql;
    private final Runner runner;
    private final TelemetryWhere w;

    DatasetTelemetryReader(String relation, TelemetrySettings settings, TelemetrySql sql, Runner runner) {
        this.relation = relation;
        this.settings = settings;
        this.sql = sql;
        this.runner = runner;
        this.w = new TelemetryWhere(sql, settings, null);
    }

    @Override
    public Set<TelemetryShape> shapes() {
        return Set.of(settings.shape());
    }

    private void need(TelemetryShape shape) {
        if (settings.shape() != shape) {
            throw new UnsupportedOperationException("This dataset holds " + settings.shape().wireName() + ", not "
                    + shape.wireName() + ".");
        }
    }

    @Override
    public Page<LogLine> logs(TelemetryQuery q) {
        need(TelemetryShape.LOGS);
        String s = logSelect() + w.where(q, "body") + " ORDER BY " + w.col("time") + " DESC LIMIT " + (q.limit() + 1);
        return Page.of(runner.run(s, q.limit() + 1).stream().map(this::logLine).toList(), q.limit());
    }

    @Override
    public List<FacetValue> logFacets(TelemetryQuery q, List<String> fields, int perField) {
        need(TelemetryShape.LOGS);
        if (fields.size() > 12) throw new IllegalArgumentException("At most 12 facets.");
        int top = Math.max(1, Math.min(perField, 50));
        List<FacetValue> out = new ArrayList<>();
        for (String field : fields) {
            String e = w.field(field);
            String s = "SELECT " + e + " AS value, count(*) AS n FROM " + relation + w.where(q, "body")
                    + " GROUP BY " + e + " ORDER BY n DESC LIMIT " + top;
            for (Map<String, Object> r : runner.run(s, top)) {
                out.add(new FacetValue(field, text(r.get("value")), number(r.get("n")).longValue()));
            }
        }
        return out;
    }

    @Override
    public List<Bucket> logHistogram(TelemetryQuery q, Duration step) {
        need(TelemetryShape.LOGS);
        long seconds = Math.max(1, step.toSeconds());
        if (Duration.between(q.from(), q.to()).toSeconds() / seconds > 2000) {
            throw new IllegalArgumentException("Too many buckets: choose a longer step.");
        }
        String b = sql.bucketMillis(w.col("time"), seconds), sev = w.colOrEmpty("severity");
        String s = "SELECT " + b + " AS b, " + sev + " AS severity, count(*) AS n FROM " + relation + w.where(q, "body")
                + " GROUP BY " + b + ", " + sev + " ORDER BY b";
        return runner.run(s, 20000).stream().map(r -> new Bucket(Instant.ofEpochMilli(number(r.get("b")).longValue()),
                text(r.get("severity")), number(r.get("n")).longValue())).toList();
    }

    @Override
    public List<LogLine> logContext(String service, Instant at, int before, int after) {
        need(TelemetryShape.LOGS);
        String time = w.col("time");
        String same = settings.has("service") && service != null ? " AND " + w.col("service") + " = " + sql.text(service) : "";
        String around = " WHERE " + time + " >= " + sql.time(at.minus(Duration.ofHours(1))) + " AND " + time + " < "
                + sql.time(at.plus(Duration.ofHours(1))) + same;
        int b = Math.max(0, Math.min(before, 200)), a = Math.max(0, Math.min(after, 200));
        List<LogLine> earlier = new ArrayList<>(runner.run(logSelect() + around + " AND " + time + " <= " + sql.time(at)
                + " ORDER BY " + time + " DESC LIMIT " + b, b).stream().map(this::logLine).toList());
        Collections.reverse(earlier);
        List<LogLine> later = runner.run(logSelect() + around + " AND " + time + " > " + sql.time(at) + " ORDER BY "
                + time + " ASC LIMIT " + a, a).stream().map(this::logLine).toList();
        List<LogLine> out = new ArrayList<>(earlier);
        out.addAll(later);
        return out;
    }

    @Override
    public Page<TraceSummary> traces(TelemetryQuery q) {
        need(TelemetryShape.SPANS);
        String parent = w.col("parentSpanId");
        String s = "SELECT " + w.col("traceId") + " AS trace_id, " + sql.epochMillis(w.col("time")) + " AS t_ms, "
                + w.col("service") + " AS service, " + w.col("name") + " AS name, " + duration() + " AS duration_ms FROM "
                + relation + w.where(q, "name") + " AND (" + parent + " = '' OR " + parent + " IS NULL) ORDER BY "
                + w.col("time") + " DESC LIMIT " + (q.limit() + 1);
        List<Map<String, Object>> roots = runner.run(s, q.limit() + 1);
        Map<String, long[]> counts = new HashMap<>();
        if (!roots.isEmpty()) {
            String ids = String.join(", ", roots.stream().map(r -> sql.text(text(r.get("trace_id")))).toList());
            String status = settings.has("status") ? w.col("status") : sql.text("");
            String c = "SELECT " + w.col("traceId") + " AS trace_id, count(*) AS n, "
                    + sql.countIf(status + " = 'Error'") + " AS errors FROM " + relation + " WHERE " + w.col("time")
                    + " >= " + sql.time(q.from()) + " AND " + w.col("time") + " < " + sql.time(q.to().plus(Duration.ofHours(1)))
                    + " AND " + w.col("traceId") + " IN (" + ids + ") GROUP BY " + w.col("traceId");
            for (Map<String, Object> r : runner.run(c, roots.size())) {
                counts.put(text(r.get("trace_id")), new long[]{number(r.get("n")).longValue(), number(r.get("errors")).longValue()});
            }
        }
        List<TraceSummary> out = roots.stream().map(r -> {
            long[] n = counts.getOrDefault(text(r.get("trace_id")), new long[]{1, 0});
            return new TraceSummary(text(r.get("trace_id")), Instant.ofEpochMilli(number(r.get("t_ms")).longValue()),
                    text(r.get("service")), text(r.get("name")), number(r.get("duration_ms")).doubleValue(), (int) n[0], (int) n[1]);
        }).toList();
        return Page.of(out, q.limit());
    }

    @Override
    public List<Span> trace(String traceId, Instant from, Instant to) {
        need(TelemetryShape.SPANS);
        String s = "SELECT " + sql.epochMillis(w.col("time")) + " AS t_ms, " + w.col("traceId") + " AS trace_id, "
                + w.col("spanId") + " AS span_id, " + w.col("parentSpanId") + " AS parent_span_id, " + w.col("service")
                + " AS service, " + w.col("name") + " AS name, " + duration() + " AS duration_ms, " + w.colOrEmpty("status")
                + " AS status, " + w.colOrEmpty("statusMessage") + " AS status_message, " + w.colOrEmpty("kind")
                + " AS kind, " + w.mapJsonOrEmpty("attributes") + " AS attributes, " + w.mapJsonOrEmpty("resource")
                + " AS resource FROM " + relation + " WHERE " + w.col("traceId") + " = " + sql.text(traceId) + " AND "
                + w.col("time") + " >= " + sql.time(from) + " AND " + w.col("time") + " < " + sql.time(to)
                + " ORDER BY " + w.col("time") + " LIMIT 5000";
        return runner.run(s, 5000).stream().map(r -> new Span(Instant.ofEpochMilli(number(r.get("t_ms")).longValue()),
                text(r.get("trace_id")), text(r.get("span_id")), text(r.get("parent_span_id")), text(r.get("service")),
                text(r.get("name")), number(r.get("duration_ms")).doubleValue(), text(r.get("status")),
                text(r.get("status_message")), text(r.get("kind")), masked(TelemetryJson.map(r.get("attributes"))),
                masked(TelemetryJson.map(r.get("resource"))))).toList();
    }

    @Override
    public List<ServiceEdge> serviceEdges(TelemetryQuery q) {
        need(TelemetryShape.SPANS);
        TelemetryWhere c = new TelemetryWhere(sql, settings, "c"), p = new TelemetryWhere(sql, settings, "p");
        List<String> where = new ArrayList<>(c.conditions(q, "name"));
        where.add(p.col("time") + " >= " + sql.time(q.from().minus(Duration.ofHours(1))));
        where.add(p.col("time") + " < " + sql.time(q.to()));
        where.add(p.col("service") + " <> " + c.col("service"));
        String status = settings.has("status") ? c.col("status") : sql.text("");
        String dur = c.duration();
        String s = "SELECT " + p.col("service") + " AS source, " + c.col("service") + " AS target, count(*) AS calls, "
                + sql.countIf(status + " = 'Error'") + " AS errors, " + sql.p95(dur) + " AS p95_ms FROM " + relation
                + " AS c JOIN " + relation + " AS p ON " + c.col("parentSpanId") + " = " + p.col("spanId") + " AND "
                + c.col("traceId") + " = " + p.col("traceId") + " WHERE " + String.join(" AND ", where)
                + " GROUP BY " + p.col("service") + ", " + c.col("service") + " ORDER BY calls DESC LIMIT 500";
        return runner.run(s, 500).stream().map(r -> new ServiceEdge(text(r.get("source")), text(r.get("target")),
                number(r.get("calls")).longValue(), number(r.get("errors")).longValue(),
                number(r.get("p95_ms")).doubleValue())).toList();
    }

    @Override
    public List<SpanStats> spanStats(TelemetryQuery q, Duration step) {
        need(TelemetryShape.SPANS);
        long seconds = Math.max(1, step.toSeconds());
        if (Duration.between(q.from(), q.to()).toSeconds() / seconds > 2000) {
            throw new IllegalArgumentException("Too many buckets: choose a longer step.");
        }
        String b = sql.bucketMillis(w.col("time"), seconds), svc = w.col("service"), dur = duration();
        String status = settings.has("status") ? w.col("status") : sql.text("");
        String s = "SELECT " + b + " AS b, " + svc + " AS service, count(*) AS calls, " + sql.countIf(status + " = 'Error'")
                + " AS errors, " + sql.quantile(dur, "0.5") + " AS p50, " + sql.p95(dur) + " AS p95 FROM " + relation
                + w.where(q, "name") + " GROUP BY " + b + ", " + svc + " ORDER BY b";
        return runner.run(s, 20000).stream().map(r -> new SpanStats(Instant.ofEpochMilli(number(r.get("b")).longValue()),
                text(r.get("service")), number(r.get("calls")).longValue(), number(r.get("errors")).longValue(),
                number(r.get("p50")).doubleValue(), number(r.get("p95")).doubleValue())).toList();
    }

    @Override
    public List<String> metricNames(TelemetryQuery q) {
        need(TelemetryShape.METRICS);
        String s = "SELECT DISTINCT " + w.col("name") + " AS name FROM " + relation + w.where(q, "name")
                + " ORDER BY name LIMIT 500";
        return runner.run(s, 500).stream().map(r -> text(r.get("name"))).toList();
    }

    @Override
    public List<MetricPoint> metric(TelemetryQuery q, String name, String aggregation, Duration step, List<String> groupBy) {
        need(TelemetryShape.METRICS);
        long seconds = Math.max(1, step.toSeconds());
        if (Duration.between(q.from(), q.to()).toSeconds() / seconds > 2000) {
            throw new IllegalArgumentException("Too many buckets: choose a longer step.");
        }
        String v = w.col("value");
        String agg = switch (aggregation == null ? "avg" : aggregation) {
            case "avg" -> "avg(" + v + ")";
            case "sum" -> "sum(" + v + ")";
            case "min" -> "min(" + v + ")";
            case "max" -> "max(" + v + ")";
            case "rate" -> "sum(" + v + ") / " + seconds + ".0";
            default -> throw new IllegalArgumentException("Aggregation is avg, sum, min, max or rate.");
        };
        String b = sql.bucketMillis(w.col("time"), seconds), svc = w.colOrEmpty("service");
        List<String> groups = groupBy == null ? List.of() : groupBy.stream().limit(3).toList();
        StringBuilder sel = new StringBuilder("SELECT " + b + " AS b, " + svc + " AS service");
        StringBuilder grp = new StringBuilder(b + ", " + svc);
        for (int i = 0; i < groups.size(); i++) {
            String e = w.field(groups.get(i));
            sel.append(", ").append(e).append(" AS g").append(i);
            grp.append(", ").append(e);
        }
        sel.append(", ").append(agg).append(" AS v, max(").append(w.colOrEmpty("unit")).append(") AS unit FROM ")
                .append(relation).append(w.where(q, "name")).append(" AND ").append(w.col("name")).append(" = ")
                .append(sql.text(name)).append(" GROUP BY ").append(grp).append(" ORDER BY b");
        return runner.run(sel.toString(), 20000).stream().map(r -> {
            Map<String, String> attrs = new LinkedHashMap<>();
            for (int i = 0; i < groups.size(); i++) attrs.put(groups.get(i), text(r.get("g" + i)));
            return new MetricPoint(Instant.ofEpochMilli(number(r.get("b")).longValue()), name, text(r.get("service")),
                    number(r.get("v")).doubleValue(), text(r.get("unit")), attrs);
        }).toList();
    }

    private String logSelect() {
        return "SELECT " + sql.epochMillis(w.col("time")) + " AS t_ms, " + w.colOrEmpty("severity") + " AS severity, "
                + w.colOrEmpty("service") + " AS service, " + w.col("body") + " AS body, " + w.colOrEmpty("traceId")
                + " AS trace_id, " + w.colOrEmpty("spanId") + " AS span_id, " + w.mapJsonOrEmpty("attributes")
                + " AS attributes, " + w.mapJsonOrEmpty("resource") + " AS resource FROM " + relation;
    }

    private String duration() {
        return w.duration();
    }

    private LogLine logLine(Map<String, Object> r) {
        return new LogLine(Instant.ofEpochMilli(number(r.get("t_ms")).longValue()), text(r.get("severity")),
                text(r.get("service")), text(r.get("body")), text(r.get("trace_id")), text(r.get("span_id")),
                masked(TelemetryJson.map(r.get("attributes"))), masked(TelemetryJson.map(r.get("resource"))));
    }

    private Map<String, String> masked(Map<String, String> values) {
        if (settings.maskedAttributes().isEmpty()) return values;
        Map<String, String> out = new LinkedHashMap<>(values);
        settings.maskedAttributes().forEach(k -> out.computeIfPresent(k, (key, v) -> "***"));
        return out;
    }

    static String text(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    static Number number(Object v) {
        if (v instanceof Number n) return n;
        if (v == null || String.valueOf(v).isBlank()) return 0;
        return Double.valueOf(String.valueOf(v));
    }
}
