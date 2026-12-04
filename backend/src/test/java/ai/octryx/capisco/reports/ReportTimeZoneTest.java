package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Period presets are computed in the caller's zone, else the configured default, else UTC - never a fixed city. */
class ReportTimeZoneTest {

    private static final ReportParameters.TenantScope NONE = new ReportParameters.TenantScope() {
        @Override public Optional<Set<Long>> visibleTenantIds() { return Optional.empty(); }
        @Override public Long ownTenantId() { return null; }
        @Override public String tenantName(Long id) { return null; }
    };

    @Test
    @DisplayName("'today' follows the zone: UTC by default, the given zone when there is one")
    void todayFollowsTheZone() throws Exception {
        var definition = new ObjectMapper().readTree("{\"name\":\"period\",\"type\":\"period\",\"default\":\"today\"}");
        // 23:30 UTC on 4 November is already 5 November in Auckland
        Clock clock = Clock.fixed(Instant.parse("2026-11-04T23:30:00Z"), ZoneOffset.UTC);
        var utc = ReportParameters.resolve(List.of(definition), Map.of(), "en", clock, NONE);
        assertEquals("2026-11-04", utc.values().get("report.period.from"));
        var auckland = ReportParameters.resolve(List.of(definition), Map.of(), "en", clock, ZoneId.of("Pacific/Auckland"), NONE);
        assertEquals("2026-11-05", auckland.values().get("report.period.from"));
        assertEquals(ZoneId.of("UTC"), ReportParameters.DEFAULT_ZONE);
    }
}
