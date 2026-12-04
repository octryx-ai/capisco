package ai.octryx.capisco.appbuilder.chart.sql;

import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A calendar offset of the time comparison or the band ("1 day", "1 week", "4 weeks", "1 month", "1 year"); weeks are
 * kept as days, so "1 week" and "7 days" are the same shift.
 *
 * @param key the short form used in column names: 1d, 1w, 4w, 1m, 1y
 */
public record Offset(int amount, ChronoUnit unit, String text, String key) {

    private static final Pattern FORM = Pattern.compile("(\\d{1,2})\\s*(day|week|month|year)s?");

    public static Offset parse(String raw) {
        Matcher m = FORM.matcher(raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT));
        if (!m.matches()) {
            throw new IllegalArgumentException("Unknown offset '" + raw + "' (N days, N weeks, N months, N years).");
        }
        int n = Integer.parseInt(m.group(1));
        if (n < 1 || n > 52) {
            throw new IllegalArgumentException("An offset is 1 to 52 units: " + raw);
        }
        return switch (m.group(2)) {
            case "day" -> n % 7 == 0 ? weeks(n / 7) : new Offset(n, ChronoUnit.DAYS, n + (n == 1 ? " day" : " days"), n + "d");
            case "week" -> weeks(n);
            case "month" -> new Offset(n, ChronoUnit.MONTHS, n + (n == 1 ? " month" : " months"), n + "m");
            default -> new Offset(n, ChronoUnit.YEARS, n + (n == 1 ? " year" : " years"), n + "y");
        };
    }

    public static Offset weeks(int n) {
        return new Offset(n * 7, ChronoUnit.DAYS, n + (n == 1 ? " week" : " weeks"), n + "w");
    }

    /** Same shift? (text and key are only how it is shown) */
    public boolean sameShift(Offset other) {
        return amount == other.amount && unit == other.unit;
    }
}
