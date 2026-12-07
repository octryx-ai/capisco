package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.BusinessCalendar;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

public class BusinessTimeTest {

    /** Bangkok office: Monday to Friday 09:00-12:00 and 13:00-18:00, 7 December 2026 (a Monday) is a holiday. */
    public static BusinessCalendar bangkok() {
        BusinessCalendar c = new BusinessCalendar();
        c.setName("Bangkok office");
        c.setTimeZone("Asia/Bangkok");
        c.setHolidays(List.of("2026-12-07"));
        List<String> day = List.of("09:00-12:00", "13:00-18:00");
        c.setWorkingHours(Map.of("MONDAY", day, "TUESDAY", day, "WEDNESDAY", day, "THURSDAY", day, "FRIDAY", day));
        return c;
    }

    @Test
    @DisplayName("Working minutes skip nights, lunch, weekends and holidays, in the calendar's time zone")
    void plus() {
        BusinessTime time = BusinessTime.of(bangkok());
        // Friday 4 Dec 17:30 Bangkok = 10:30 UTC; 4 hours on: 30 min Friday, Monday is a holiday, Tuesday 09:00 + 3h30.
        Instant friday = Instant.parse("2026-12-04T10:30:00Z");
        assertEquals(Instant.parse("2026-12-08T06:30:00Z"), time.plus(friday, 240), "Tuesday 13:30 Bangkok");
        assertEquals(240, time.minutesBetween(friday, Instant.parse("2026-12-08T06:30:00Z")));
        assertEquals(Instant.parse("2026-12-08T02:00:00Z"), time.plus(Instant.parse("2026-12-05T03:00:00Z"), 0),
                "time started on a Saturday begins on the next working morning");
    }

    @Test
    @DisplayName("Without a calendar every minute counts; a calendar without hours counts whole working days")
    void plain() {
        Instant start = Instant.parse("2026-12-05T10:00:00Z");
        assertEquals(Instant.parse("2026-12-05T12:00:00Z"), BusinessTime.of(null).plus(start, 120));
        BusinessCalendar weekdays = new BusinessCalendar();
        weekdays.setName("Weekdays");
        assertEquals(Instant.parse("2026-12-07T02:00:00Z"), BusinessTime.of(weekdays).plus(start, 120), "Saturday and Sunday skipped");
    }

    @Test
    @DisplayName("Unknown zones and broken hours are refused when a calendar is saved")
    void problems() {
        BusinessCalendar c = bangkok();
        assertTrue(BusinessTime.problems(c).isEmpty());
        c.setTimeZone("Mars/Base");
        c.setWorkingHours(Map.of("MONDAY", List.of("13:00-12:00")));
        assertEquals(2, BusinessTime.problems(c).size());
        c.setTimeZone(null);
        c.setWorkingHours(Map.of("FUNDAY", List.of("09:00-17:00")));
        assertEquals(List.of("Unknown weekday 'FUNDAY'"), BusinessTime.problems(c));
    }
}
