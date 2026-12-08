package ai.octryx.capisco.moduleapi.telemetry;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * The rows every telemetry source answers in, whatever its query language: widgets know these shapes, never the
 * source. Durations are milliseconds; attribute maps hold text values.
 */
public final class Telemetry {

    private Telemetry() {
    }

    /** One log line. */
    public record LogLine(Instant time, String severity, String service, String body, String traceId, String spanId,
                          Map<String, String> attributes, Map<String, String> resource) {
    }

    /** One span of a trace; {@code parentSpanId} is empty for a root. */
    public record Span(Instant start, String traceId, String spanId, String parentSpanId, String service, String name,
                       double durationMs, String status, String statusMessage, String kind,
                       Map<String, String> attributes, Map<String, String> resource) {
    }

    /** A trace as a list shows it: its root and totals. */
    public record TraceSummary(String traceId, Instant start, String rootService, String rootName, double durationMs,
                               int spans, int errors) {
    }

    /** Calls from one service to another in the window. */
    public record ServiceEdge(String source, String target, long calls, long errors, double p95Ms) {
    }

    /** One value of a metric series at a time. */
    public record MetricPoint(Instant time, String name, String service, double value, String unit,
                              Map<String, String> attributes) {
    }

    /** Requests, errors and latency of one service in one time bucket, from its spans. */
    public record SpanStats(Instant start, String service, long calls, long errors, double p50Ms, double p95Ms) {
    }

    /** How often a field holds a value among the matching rows. */
    public record FacetValue(String field, String value, long count) {
    }

    /** Matching log lines per time bucket and severity. */
    public record Bucket(Instant start, String severity, long count) {
    }

    /** A page of results; {@code more} when the limit cut it. */
    public record Page<T>(List<T> rows, boolean more) {
        public static <T> Page<T> of(List<T> rows, int limit) {
            return rows.size() > limit ? new Page<>(List.copyOf(rows.subList(0, limit)), true)
                    : new Page<>(List.copyOf(rows), false);
        }
    }
}
