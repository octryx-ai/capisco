package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.sql.Grain;
import ai.octryx.capisco.appbuilder.chart.sql.Offset;
import ai.octryx.capisco.appbuilder.chart.sql.TimeWindow;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.*;

/** Time ranges and grains in a zone - calendar days stay days across the DST switch (25.10.2026 in Paris). */
class TimeWindowTest {

    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final Instant NOW = ChartFixture.NOW; // Wed 04.11.2026 11:15 Paris

    private static TimeWindow w(String text) {
        return TimeWindow.parse(text, NOW, PARIS);
    }

    @Test
    @DisplayName("Relative ranges: sliding for minutes/hours, aligned to the unit for days/weeks/months")
    void relative() {
        assertEquals(new TimeWindow(Instant.parse("2026-11-04T09:15:00Z"), NOW), w("last 60 minutes"));
        assertEquals(new TimeWindow(Instant.parse("2026-11-03T10:15:00Z"), NOW), w("last 24 hours"));
        assertEquals(Instant.parse("2026-10-28T23:00:00Z"), w("last 7 days").from(), "midnight Paris six days back");
        assertEquals(Instant.parse("2026-10-25T23:00:00Z"), w("Last 2 Weeks").from(), "Monday of the previous week");
        assertEquals(Instant.parse("2026-09-30T22:00:00Z"), w("last 2 months").from(), "01.10. in summer time");
        assertEquals(new TimeWindow(Instant.parse("2026-11-03T23:00:00Z"), Instant.parse("2026-11-04T23:00:00Z")), w("today"));
        assertEquals(Instant.parse("2026-11-01T23:00:00Z"), w("this week").from());
        assertEquals(new TimeWindow(Instant.parse("2026-10-01T00:00:00Z"), Instant.parse("2026-10-02T12:00:00Z")),
                w("between 2026-10-01T02:00:00 and 2026-10-02T12:00:00Z"));
        assertThrows(IllegalArgumentException.class, () -> w("last week"));
        assertThrows(IllegalArgumentException.class, () -> w("between 2026-10-02 and 2026-10-01"));
    }

    @Test
    @DisplayName("One week earlier is the same local time, across the DST switch")
    void earlierAcrossDst() {
        TimeWindow today = w("today");
        TimeWindow weekAgo = today.earlier(Offset.parse("7 days"), PARIS);
        assertEquals(Instant.parse("2026-10-27T23:00:00Z"), weekAgo.from());
        TimeWindow fourWeeks = today.earlier(Offset.parse("4 weeks"), PARIS);
        assertEquals(Instant.parse("2026-10-06T22:00:00Z"), fourWeeks.from(), "summer time: 22:00 UTC is midnight");
        assertEquals("1w", Offset.parse("7 days").key());
        assertTrue(Offset.parse("1 week").sameShift(Offset.parse("7 days")));
    }

    @Test
    @DisplayName("Grains truncate like the databases: weeks on Monday, quarters on their first month")
    void grains() {
        LocalDateTime t = LocalDateTime.parse("2026-11-04T11:17:42");
        assertEquals(LocalDateTime.parse("2026-11-04T11:15:00"), Grain.FIFTEEN_MINUTES.truncate(t));
        assertEquals(LocalDateTime.parse("2026-11-04T11:15:00"), Grain.FIVE_MINUTES.truncate(t));
        assertEquals(LocalDateTime.parse("2026-11-02T00:00:00"), Grain.WEEK.truncate(t));
        assertEquals(LocalDateTime.parse("2026-10-01T00:00:00"), Grain.QUARTER.truncate(t));
        assertEquals(LocalDateTime.parse("2027-01-01T00:00:00"), Grain.QUARTER.next(Grain.QUARTER.truncate(t)));
    }
}
