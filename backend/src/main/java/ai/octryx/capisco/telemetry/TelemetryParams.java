package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads the page parameters of the telemetry providers: times as ISO instants, epoch milliseconds or relative to now
 * ({@code -15m}, {@code -2h}, {@code -7d}, {@code now}); filters as JSON objects of field to values.
 */
final class TelemetryParams {

    private static final Pattern RELATIVE = Pattern.compile("-(\\d{1,6})([smhd])");
    private static final Pattern STEP = Pattern.compile("(\\d{1,6})([smhd])");
    private static final ObjectMapper JSON = new ObjectMapper();

    private TelemetryParams() {
    }

    static Instant time(String text, Instant fallback, Instant now) {
        if (text == null || text.isBlank()) return fallback;
        String t = text.strip();
        if (t.equals("now")) return now;
        Matcher m = RELATIVE.matcher(t);
        if (m.matches()) return now.minus(duration(Long.parseLong(m.group(1)), m.group(2)));
        if (t.matches("\\d{10,14}")) return Instant.ofEpochMilli(Long.parseLong(t));
        try {
            return Instant.parse(t);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Not a time: " + t + " (ISO, epoch ms, now or e.g. -15m).");
        }
    }

    static Duration step(String text, Duration fallback) {
        if (text == null || text.isBlank()) return fallback;
        Matcher m = STEP.matcher(text.strip());
        if (!m.matches()) throw new IllegalArgumentException("Not a step: " + text + " (e.g. 30s, 5m, 1h).");
        return duration(Long.parseLong(m.group(1)), m.group(2));
    }

    /** About 60 buckets over the window, on a round step. */
    static Duration autoStep(Instant from, Instant to) {
        long seconds = Math.max(1, Duration.between(from, to).toSeconds() / 60);
        for (long s : new long[]{1, 5, 10, 30, 60, 300, 600, 1800, 3600, 10800, 21600, 43200, 86400}) {
            if (seconds <= s) return Duration.ofSeconds(s);
        }
        return Duration.ofDays(1);
    }

    private static Duration duration(long n, String unit) {
        return switch (unit) {
            case "s" -> Duration.ofSeconds(n);
            case "m" -> Duration.ofMinutes(n);
            case "h" -> Duration.ofHours(n);
            default -> Duration.ofDays(n);
        };
    }

    @SuppressWarnings("unchecked")
    static Map<String, List<String>> filters(String json) {
        if (json == null || json.isBlank()) return Map.of();
        Map<String, Object> raw;
        try {
            raw = JSON.readValue(json, Map.class);
        } catch (Exception e) {
            throw new IllegalArgumentException("Filters are a JSON object of field to values.");
        }
        Map<String, List<String>> out = new LinkedHashMap<>();
        raw.forEach((k, v) -> {
            List<String> values = v instanceof List<?> l ? l.stream().map(String::valueOf).toList()
                    : v == null ? List.of() : List.of(String.valueOf(v));
            if (!values.isEmpty()) out.put(k, values);
        });
        return out;
    }

    static List<String> list(String text) {
        if (text == null || text.isBlank()) return List.of();
        return Arrays.stream(text.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList();
    }

    static Long number(String text) {
        if (text == null || text.isBlank()) return null;
        try {
            return Long.valueOf(text.strip());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Not a number: " + text);
        }
    }

    /** The query of the common parameters: from, to, q, include, exclude, traceId, since, minDurationMs. */
    static TelemetryQuery query(Map<String, String> p, int limit, Instant now) {
        Instant to = time(p.get("to"), now, now);
        Instant from = time(p.get("from"), to.minus(Duration.ofHours(1)), now);
        return new TelemetryQuery(from, to, p.get("q"), filters(p.get("include")), filters(p.get("exclude")),
                p.get("traceId"), p.get("since") == null ? null : time(p.get("since"), null, now),
                number(p.get("minDurationMs")), limit);
    }
}
