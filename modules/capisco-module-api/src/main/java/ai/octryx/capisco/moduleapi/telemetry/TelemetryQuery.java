package ai.octryx.capisco.moduleapi.telemetry;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * What a page asks of a telemetry source: a time window, free text, field filters and a row limit. The host checks the
 * window and the limit before a reader sees the query; a reader still translates every value into its own query
 * language as data (escaped, never spliced), and adds the caller's tenant condition itself.
 *
 * @param include   field -> values, any of which matches ({@code severity}, {@code service}, {@code attr.<key>},
 *                  {@code resource.<key>}, {@code status}, {@code name})
 * @param exclude   field -> values none of which may match
 * @param traceId   only rows of this trace, or null
 * @param since     only rows newer than this moment (live mode), or null
 * @param minDurationMs spans at least this long, or null
 */
public record TelemetryQuery(Instant from, Instant to, String text, Map<String, List<String>> include,
                             Map<String, List<String>> exclude, String traceId, Instant since, Long minDurationMs,
                             int limit) {

    /** The widest window one query may cover. */
    public static final Duration MAX_WINDOW = Duration.ofDays(31);
    /** The most rows one query returns. */
    public static final int MAX_ROWS = 5000;

    public TelemetryQuery {
        Objects.requireNonNull(from, "from");
        Objects.requireNonNull(to, "to");
        if (!from.isBefore(to)) throw new IllegalArgumentException("The window ends before it starts.");
        if (Duration.between(from, to).compareTo(MAX_WINDOW) > 0) {
            throw new IllegalArgumentException("The window is longer than 31 days.");
        }
        text = text == null || text.isBlank() ? null : text.strip();
        include = include == null ? Map.of() : Map.copyOf(include);
        exclude = exclude == null ? Map.of() : Map.copyOf(exclude);
        traceId = traceId == null || traceId.isBlank() ? null : traceId.strip();
        limit = Math.max(1, Math.min(limit, MAX_ROWS));
    }

    public List<String> included(String field) {
        return include.getOrDefault(field, List.of());
    }

    public List<String> excluded(String field) {
        return exclude.getOrDefault(field, List.of());
    }
}
