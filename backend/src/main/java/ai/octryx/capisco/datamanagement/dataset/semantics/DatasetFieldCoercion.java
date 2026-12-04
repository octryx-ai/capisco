package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;

/**
 * A value from a spec or a request, typed for its field before it goes anywhere near SQL: a number
 * field gets a {@link BigDecimal}, a time field an {@link Instant}, a flag a {@link Boolean}, text
 * stays a String.
 */
public final class DatasetFieldCoercion {

    public static final int MAX_TEXT = 10_000;
    private static final Pattern NUMBER = Pattern.compile("-?\\d{1,30}(\\.\\d{1,30})?([eE][-+]?\\d{1,3})?");

    private DatasetFieldCoercion() {
    }

    /** @param zone the zone a local date / date-time is read in */
    public static Object coerce(FieldType type, Object raw, ZoneId zone) {
        if (raw == null) {
            throw new IllegalArgumentException("A value is missing.");
        }
        if (!(raw instanceof String || raw instanceof Number || raw instanceof Boolean)) {
            throw new IllegalArgumentException("A value must be text, a number or a boolean.");
        }
        String text = String.valueOf(raw).trim();
        if (text.length() > MAX_TEXT) {
            throw new IllegalArgumentException("A value is longer than " + MAX_TEXT + " characters.");
        }
        return switch (type) {
            case NUMBER -> number(raw, text);
            case BOOLEAN -> {
                if (raw instanceof Boolean b) yield b;
                if (text.equalsIgnoreCase("true") || text.equalsIgnoreCase("false")) yield Boolean.valueOf(text);
                throw new IllegalArgumentException("'" + shorten(text) + "' is not true or false.");
            }
            case TIME -> instant(text, zone);
            case TEXT -> raw instanceof String s ? s.replace("\u0000", "") : text;
        };
    }

    private static BigDecimal number(Object raw, String text) {
        if (raw instanceof Double d && (d.isNaN() || d.isInfinite())) {
            throw new IllegalArgumentException("Not a number: " + d);
        }
        if (!NUMBER.matcher(text).matches()) {
            throw new IllegalArgumentException("'" + shorten(text) + "' is not a number.");
        }
        return new BigDecimal(text);
    }

    /** ISO instant, date-time with offset, local date-time or local date (start of day) in {@code zone}. */
    public static Instant instant(String text, ZoneId zone) {
        try {
            if (text.endsWith("Z") || text.matches(".*[+-]\\d{2}:\\d{2}$")) {
                return OffsetDateTime.parse(text).toInstant();
            }
            if (text.length() == 10) {
                return LocalDate.parse(text).atStartOfDay(zone).toInstant();
            }
            return LocalDateTime.parse(text.replace(' ', 'T')).atZone(zone).toInstant();
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("'" + shorten(text) + "' is not a date or time (ISO 8601).");
        }
    }

    private static String shorten(String text) {
        return text.length() > 40 ? text.substring(0, 40) + "..." : text;
    }
}
