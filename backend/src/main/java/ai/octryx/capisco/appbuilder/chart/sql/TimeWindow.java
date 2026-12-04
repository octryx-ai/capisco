package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetFieldCoercion;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A chart's time range as two instants, {@code [from, to)}, resolved on the server from a short text - the spec's
 * {@code time.range} or the page value behind {@code time.param}:
 *
 * <ul>
 *   <li>{@code last N minutes|hours} - sliding, up to now;</li>
 *   <li>{@code last N days|weeks|months} - from the start of the day / week (Monday) / month N-1 units back, up to now,
 *       so N buckets including the running one;</li>
 *   <li>{@code today}, {@code yesterday}, {@code this week}, {@code this month};</li>
 *   <li>{@code between A and B} - ISO dates or date-times (local in the zone unless they carry an offset), B exclusive.</li>
 * </ul>
 * Days, weeks and months are calendar units in the chart's zone, so a day across a DST switch is still one day.
 */
public record TimeWindow(Instant from, Instant to) {

    private static final Pattern LAST = Pattern.compile("last\\s+(\\d{1,5})\\s+(minute|hour|day|week|month)s?");
    private static final Pattern BETWEEN = Pattern.compile("between\\s+(\\S+)\\s+and\\s+(\\S+)");

    public static TimeWindow parse(String text, Instant now, ZoneId zone) {
        String t = text == null ? "" : text.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        ZonedDateTime here = now.atZone(zone);
        ZonedDateTime today = here.truncatedTo(ChronoUnit.DAYS);
        Matcher m = LAST.matcher(t);
        if (m.matches()) {
            int n = Integer.parseInt(m.group(1));
            if (n < 1 || n > 10_000) {
                throw new IllegalArgumentException("last N takes N from 1 to 10000.");
            }
            ZonedDateTime from = switch (m.group(2)) {
                case "minute" -> here.minusMinutes(n);
                case "hour" -> here.minusHours(n);
                case "day" -> today.minusDays(n - 1L);
                case "week" -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(n - 1L);
                default -> today.withDayOfMonth(1).minusMonths(n - 1L);
            };
            return new TimeWindow(from.toInstant(), now);
        }
        m = BETWEEN.matcher(t);
        if (m.matches()) {
            Instant from = DatasetFieldCoercion.instant(m.group(1).toUpperCase(Locale.ROOT), zone);
            Instant to = DatasetFieldCoercion.instant(m.group(2).toUpperCase(Locale.ROOT), zone);
            if (!to.isAfter(from)) {
                throw new IllegalArgumentException("The end of the time range must lie after its start.");
            }
            return new TimeWindow(from, to);
        }
        return switch (t) {
            case "today" -> new TimeWindow(today.toInstant(), today.plusDays(1).toInstant());
            case "yesterday" -> new TimeWindow(today.minusDays(1).toInstant(), today.toInstant());
            case "this week" -> {
                ZonedDateTime monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                yield new TimeWindow(monday.toInstant(), monday.plusWeeks(1).toInstant());
            }
            case "this month" -> {
                ZonedDateTime first = today.withDayOfMonth(1);
                yield new TimeWindow(first.toInstant(), first.plusMonths(1).toInstant());
            }
            default -> throw new IllegalArgumentException("Unknown time range '" + text
                    + "' (last N minutes|hours|days|weeks|months, today, yesterday, this week, this month, between A and B).");
        };
    }

    /** The same range one offset earlier, in calendar units of the zone. */
    public TimeWindow earlier(Offset offset, ZoneId zone) {
        return new TimeWindow(from.atZone(zone).minus(offset.amount(), offset.unit()).toInstant(),
                to.atZone(zone).minus(offset.amount(), offset.unit()).toInstant());
    }
}
