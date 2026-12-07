package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.BusinessCalendar;

import java.time.*;
import java.util.*;

/**
 * Counts time the way a business calendar works: only working days, only their working hours, in the calendar's time
 * zone, without its holidays. Without a calendar every minute counts.
 */
public final class BusinessTime {

    static final int MAX_DAYS = 3660;
    private static final int DAY = 24 * 60;

    private final BusinessCalendar calendar;
    private final ZoneId zone;
    private final Map<DayOfWeek, List<int[]>> hours;

    private BusinessTime(BusinessCalendar calendar) {
        this.calendar = calendar;
        this.zone = calendar == null ? ZoneOffset.UTC : zone(calendar.getTimeZone());
        this.hours = calendar == null ? Map.of() : hours(calendar.getWorkingHours());
    }

    public static BusinessTime of(BusinessCalendar calendar) {
        return new BusinessTime(calendar);
    }

    /** One sentence per problem of a calendar's time zone and hours; empty when it can be used. */
    public static List<String> problems(BusinessCalendar calendar) {
        List<String> out = new ArrayList<>();
        try {
            zone(calendar.getTimeZone());
        } catch (DateTimeException e) {
            out.add("Unknown time zone '" + calendar.getTimeZone() + "'");
        }
        try {
            hours(calendar.getWorkingHours());
        } catch (IllegalArgumentException e) {
            out.add(e.getMessage());
        }
        return out;
    }

    /** The moment {@code minutes} of working time after {@code start}. */
    public Instant plus(Instant start, long minutes) {
        if (calendar == null) return start.plus(Duration.ofMinutes(minutes));
        long left = minutes * 60;
        LocalDate day = start.atZone(zone).toLocalDate();
        for (int i = 0; i < MAX_DAYS; i++, day = day.plusDays(1)) {
            for (int[] span : intervals(day)) {
                Instant from = at(day, span[0]);
                Instant to = at(day, span[1]);
                if (!to.isAfter(start)) continue;
                Instant begin = from.isBefore(start) ? start : from;
                long available = Duration.between(begin, to).toSeconds();
                if (left <= available) return begin.plusSeconds(left);
                left -= available;
            }
        }
        throw new IllegalStateException("The calendar '" + calendar.getName() + "' has no working time in ten years");
    }

    /** Working minutes between two moments; zero when {@code to} is not after {@code from}. */
    public long minutesBetween(Instant from, Instant to) {
        if (!to.isAfter(from)) return 0;
        if (calendar == null) return Duration.between(from, to).toMinutes();
        long seconds = 0;
        LocalDate last = to.atZone(zone).toLocalDate();
        LocalDate day = from.atZone(zone).toLocalDate();
        for (int i = 0; i < MAX_DAYS && !day.isAfter(last); i++, day = day.plusDays(1)) {
            for (int[] span : intervals(day)) {
                Instant a = at(day, span[0]);
                Instant b = at(day, span[1]);
                Instant begin = a.isBefore(from) ? from : a;
                Instant end = b.isAfter(to) ? to : b;
                if (end.isAfter(begin)) seconds += Duration.between(begin, end).toSeconds();
            }
        }
        return seconds / 60;
    }

    List<int[]> intervals(LocalDate day) {
        if (!calendar.isWorkingDay(day)) return List.of();
        return hours.getOrDefault(day.getDayOfWeek(), List.of(new int[]{0, DAY}));
    }

    private Instant at(LocalDate day, int minuteOfDay) {
        if (minuteOfDay >= DAY) return day.plusDays(1).atStartOfDay(zone).toInstant();
        return day.atTime(minuteOfDay / 60, minuteOfDay % 60).atZone(zone).toInstant();
    }

    private static ZoneId zone(String name) {
        return name == null || name.isBlank() ? ZoneOffset.UTC : ZoneId.of(name.strip());
    }

    /** Parses "MONDAY": ["08:00-12:00"]; spans must be in order, not overlap and stay within the day. */
    private static Map<DayOfWeek, List<int[]>> hours(Map<String, List<String>> raw) {
        Map<DayOfWeek, List<int[]>> out = new EnumMap<>(DayOfWeek.class);
        if (raw == null) return out;
        raw.forEach((dayName, spans) -> {
            DayOfWeek day;
            try {
                day = DayOfWeek.valueOf(dayName.strip().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("Unknown weekday '" + dayName + "'");
            }
            List<int[]> parsed = new ArrayList<>();
            int previous = -1;
            for (String span : spans == null ? List.<String>of() : spans) {
                int[] s = span(span);
                if (s[0] < previous) throw new IllegalArgumentException("Hours of " + day + " overlap or are out of order");
                previous = s[1];
                parsed.add(s);
            }
            out.put(day, parsed);
        });
        return out;
    }

    private static int[] span(String text) {
        String[] parts = text == null ? new String[0] : text.strip().split("-");
        if (parts.length != 2) throw new IllegalArgumentException("Hours '" + text + "' are not like 08:00-17:00");
        int from = minute(parts[0], text);
        int to = minute(parts[1], text);
        if (to <= from) throw new IllegalArgumentException("Hours '" + text + "' end before they start");
        return new int[]{from, to};
    }

    private static int minute(String hhmm, String text) {
        String[] p = hhmm.strip().split(":");
        try {
            int h = Integer.parseInt(p[0]);
            int m = p.length > 1 ? Integer.parseInt(p[1]) : 0;
            if (p.length > 2 || h < 0 || m < 0 || m > 59 || h > 24 || (h == 24 && m > 0)) throw new NumberFormatException();
            return h * 60 + m;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Hours '" + text + "' are not like 08:00-17:00");
        }
    }
}
