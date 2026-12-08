package ai.octryx.capisco.moduleapi.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.Telemetry.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Reads one telemetry source for the current caller. Every method returns only rows of the caller's tenants and fails
 * closed (throws) when it cannot add that condition. A source answers the shapes it declares; the others throw
 * {@link UnsupportedOperationException}. All methods are read-only.
 */
public interface TelemetryReader {

    /** The shapes this source holds. */
    Set<TelemetryShape> shapes();

    /** Log lines, newest first. */
    default Page<LogLine> logs(TelemetryQuery q) {
        throw new UnsupportedOperationException("This source has no logs.");
    }

    /** The most frequent values of each field among the matching log lines, at most {@code perField} each. */
    default List<FacetValue> logFacets(TelemetryQuery q, List<String> fields, int perField) {
        throw new UnsupportedOperationException("This source has no logs.");
    }

    /** Matching log lines per bucket of {@code step} and severity. */
    default List<Bucket> logHistogram(TelemetryQuery q, Duration step) {
        throw new UnsupportedOperationException("This source has no logs.");
    }

    /**
     * The lines of the same service around a moment: {@code before} lines up to it and {@code after} lines after it,
     * oldest first.
     */
    default List<LogLine> logContext(String service, Instant at, int before, int after) {
        throw new UnsupportedOperationException("This source has no logs.");
    }

    /** Traces that match, newest first. */
    default Page<TraceSummary> traces(TelemetryQuery q) {
        throw new UnsupportedOperationException("This source has no traces.");
    }

    /** The spans of one trace in the window, by start. */
    default List<Span> trace(String traceId, Instant from, Instant to) {
        throw new UnsupportedOperationException("This source has no traces.");
    }

    /** Calls between services, from spans whose parent belongs to another service. */
    default List<ServiceEdge> serviceEdges(TelemetryQuery q) {
        throw new UnsupportedOperationException("This source has no traces.");
    }

    /** Calls, errors and latency per bucket of {@code step} and service, from the matching spans. */
    default List<SpanStats> spanStats(TelemetryQuery q, Duration step) {
        throw new UnsupportedOperationException("This source has no traces.");
    }

    /** The names of the metrics in the window. */
    default List<String> metricNames(TelemetryQuery q) {
        throw new UnsupportedOperationException("This source has no metrics.");
    }

    /**
     * A metric per bucket of {@code step}, one series per service (and per attribute in {@code groupBy}, if any);
     * {@code aggregation} is avg, sum, min, max or rate.
     */
    default List<MetricPoint> metric(TelemetryQuery q, String name, String aggregation, Duration step,
                                     List<String> groupBy) {
        throw new UnsupportedOperationException("This source has no metrics.");
    }
}
