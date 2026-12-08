package ai.octryx.capisco.moduleapi.telemetry;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The shapes telemetry takes, whatever the source: a log line, a span, a metric point. Each names the roles a dataset's
 * columns play and the column an OpenTelemetry table (ClickStack, the collector's ClickHouse exporter) uses for them.
 */
public enum TelemetryShape {

    LOGS(List.of(
            Role.column("time", true, "Timestamp"), Role.column("body", true, "Body"),
            Role.column("severity", false, "SeverityText"), Role.column("service", false, "ServiceName"),
            Role.column("traceId", false, "TraceId"), Role.column("spanId", false, "SpanId"),
            Role.map("attributes", "LogAttributes"), Role.map("resource", "ResourceAttributes"))),

    SPANS(List.of(
            Role.column("time", true, "Timestamp"), Role.column("traceId", true, "TraceId"),
            Role.column("spanId", true, "SpanId"), Role.column("parentSpanId", true, "ParentSpanId"),
            Role.column("service", true, "ServiceName"), Role.column("name", true, "SpanName"),
            Role.column("duration", true, "Duration"), Role.column("status", false, "StatusCode"),
            Role.column("statusMessage", false, "StatusMessage"), Role.column("kind", false, "SpanKind"),
            Role.map("attributes", "SpanAttributes"), Role.map("resource", "ResourceAttributes"))),

    METRICS(List.of(
            Role.column("time", true, "TimeUnix"), Role.column("name", true, "MetricName"),
            Role.column("value", true, "Value"), Role.column("service", false, "ServiceName"),
            Role.column("unit", false, "MetricUnit"), Role.map("attributes", "Attributes"),
            Role.map("resource", "ResourceAttributes")));

    /** A part a column plays; {@code map} roles hold key-value attributes (a ClickHouse Map, a JSON column). */
    public record Role(String key, boolean required, boolean map, String otelColumn) {
        public static Role column(String key, boolean required, String otel) {
            return new Role(key, required, false, otel);
        }

        public static Role map(String key, String otel) {
            return new Role(key, false, true, otel);
        }
    }

    private final List<Role> roles;

    TelemetryShape(List<Role> roles) {
        this.roles = roles;
    }

    public List<Role> roles() {
        return roles;
    }

    public Role role(String key) {
        return roles.stream().filter(r -> r.key().equals(key)).findFirst().orElse(null);
    }

    /** The OpenTelemetry column for every role. */
    public Map<String, String> otelColumns() {
        Map<String, String> out = new LinkedHashMap<>();
        roles.forEach(r -> out.put(r.key(), r.otelColumn()));
        return out;
    }

    public String wireName() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static TelemetryShape of(String text) {
        if (text == null) throw new IllegalArgumentException("Name the shape: logs, spans or metrics.");
        try {
            return valueOf(text.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown shape '" + text + "': logs, spans or metrics.");
        }
    }
}
