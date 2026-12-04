package ai.octryx.capisco.appbuilder.chart.sql;

import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;

/**
 * The time grid of a chart's x axis. Each grain knows how the server truncates and steps a local time - the same grid
 * the database builds, so missing buckets can be filled (weeks start on Monday, as in all three dialects).
 */
public enum Grain {
    MINUTE("minute", 1, ChronoUnit.MINUTES),
    FIVE_MINUTES("5m", 5, ChronoUnit.MINUTES),
    FIFTEEN_MINUTES("15m", 15, ChronoUnit.MINUTES),
    HOUR("hour", 1, ChronoUnit.HOURS),
    DAY("day", 1, ChronoUnit.DAYS),
    WEEK("week", 1, ChronoUnit.WEEKS),
    MONTH("month", 1, ChronoUnit.MONTHS),
    QUARTER("quarter", 3, ChronoUnit.MONTHS),
    YEAR("year", 1, ChronoUnit.YEARS);

    public final String wire;
    /** The step: {@code amount} of {@code unit}. */
    public final int amount;
    public final ChronoUnit unit;

    Grain(String wire, int amount, ChronoUnit unit) {
        this.wire = wire;
        this.amount = amount;
        this.unit = unit;
    }

    public static Grain parse(String text) {
        for (Grain g : values()) {
            if (g.wire.equalsIgnoreCase(text == null ? "" : text.trim())) {
                return g;
            }
        }
        throw new IllegalArgumentException("Unknown grain '" + text
                + "' (minute, 5m, 15m, hour, day, week, month, quarter, year).");
    }

    /** The start of the bucket a local time falls in. */
    public LocalDateTime truncate(LocalDateTime t) {
        return switch (this) {
            case MINUTE -> t.truncatedTo(ChronoUnit.MINUTES);
            case FIVE_MINUTES, FIFTEEN_MINUTES -> t.truncatedTo(ChronoUnit.HOURS).plusMinutes(t.getMinute() / amount * (long) amount);
            case HOUR -> t.truncatedTo(ChronoUnit.HOURS);
            case DAY -> t.truncatedTo(ChronoUnit.DAYS);
            case WEEK -> t.truncatedTo(ChronoUnit.DAYS).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> t.truncatedTo(ChronoUnit.DAYS).withDayOfMonth(1);
            case QUARTER -> t.truncatedTo(ChronoUnit.DAYS).withDayOfMonth(1).withMonth((t.getMonthValue() - 1) / 3 * 3 + 1);
            case YEAR -> t.truncatedTo(ChronoUnit.DAYS).withDayOfYear(1);
        };
    }

    public LocalDateTime next(LocalDateTime bucketStart) {
        return bucketStart.plus(amount, unit);
    }

    /** At most a week - the band compares the same time of earlier weeks. */
    public boolean withinWeek() {
        return compareTo(WEEK) <= 0;
    }
}
