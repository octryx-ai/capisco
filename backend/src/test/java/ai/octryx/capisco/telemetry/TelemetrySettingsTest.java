package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Telemetry settings are checked names only; the suggestion finds the OpenTelemetry tables; parameters parse strictly. */
class TelemetrySettingsTest {

    @Test
    void settingsRefuseWhatIsNotAName() {
        assertThrows(IllegalArgumentException.class, () -> new TelemetrySettings(TelemetryShape.LOGS,
                Map.of("time", "Timestamp", "body", "Body; DROP TABLE x"), "ns", List.of()));
        assertThrows(IllegalArgumentException.class, () -> new TelemetrySettings(TelemetryShape.LOGS,
                Map.of("time", "Timestamp"), "ns", List.of()), "body is required");
        assertThrows(IllegalArgumentException.class, () -> new TelemetrySettings(TelemetryShape.LOGS,
                Map.of("time", "Timestamp", "body", "Body", "duration", "Duration"), "ns", List.of()), "no such role");
        assertThrows(IllegalArgumentException.class, () -> new TelemetrySettings(TelemetryShape.LOGS,
                Map.of("time", "Timestamp", "body", "Body"), "minutes", List.of()));
        assertThrows(IllegalArgumentException.class, () -> new TelemetrySettings(TelemetryShape.LOGS,
                Map.of("time", "Timestamp", "body", "Body"), "ns", List.of("card'")));
    }

    @Test
    void settingsTravelAsJson() {
        TelemetrySettings s = new TelemetrySettings(TelemetryShape.SPANS, TelemetrySettings.otel(TelemetryShape.SPANS).columns(),
                "us", List.of("user.email"));
        TelemetrySettings back = TelemetrySettings.fromJson(s.toJson()).orElseThrow();
        assertEquals(s, back);
        assertTrue(TelemetrySettings.fromJson(null).isEmpty());
    }

    @Test
    void theSuggestionRecognisesOpenTelemetryTables() {
        var logs = TelemetrySettingsController.suggest(List.of("Timestamp", "TraceId", "SpanId", "SeverityText",
                "ServiceName", "Body", "LogAttributes", "ResourceAttributes", "TenantId")).orElseThrow();
        assertEquals(TelemetryShape.LOGS, logs.shape());
        assertEquals("SeverityText", logs.column("severity"));
        var spans = TelemetrySettingsController.suggest(List.of("Timestamp", "TraceId", "SpanId", "ParentSpanId",
                "SpanName", "ServiceName", "Duration", "StatusCode")).orElseThrow();
        assertEquals(TelemetryShape.SPANS, spans.shape());
        var metrics = TelemetrySettingsController.suggest(List.of("TimeUnix", "MetricName", "Value", "ServiceName"));
        assertEquals(TelemetryShape.METRICS, metrics.orElseThrow().shape());
        assertTrue(TelemetrySettingsController.suggest(List.of("order_id", "amount")).isEmpty());
    }

    @Test
    void parametersParseStrictly() {
        Instant now = Instant.parse("2026-12-08T12:00:00Z");
        assertEquals(now.minus(Duration.ofMinutes(15)), TelemetryParams.time("-15m", null, now));
        assertEquals(Instant.parse("2026-12-08T10:00:00Z"), TelemetryParams.time("2026-12-08T10:00:00Z", null, now));
        assertEquals(Instant.ofEpochMilli(1765188000000L), TelemetryParams.time("1765188000000", null, now));
        assertThrows(IllegalArgumentException.class, () -> TelemetryParams.time("yesterday", null, now));
        assertEquals(Duration.ofSeconds(60), TelemetryParams.autoStep(now.minus(Duration.ofHours(1)), now));
        assertEquals(Map.of("severity", List.of("ERROR", "WARN")), TelemetryParams.filters("{\"severity\":[\"ERROR\",\"WARN\"]}"));
        assertThrows(IllegalArgumentException.class, () -> TelemetryParams.filters("severity=ERROR"));
        TelemetryQuery q = TelemetryParams.query(Map.of("from", "-2h", "q", " timed out "), 50, now);
        assertEquals(now.minus(Duration.ofHours(2)), q.from());
        assertEquals("timed out", q.text());
        assertThrows(IllegalArgumentException.class, () -> TelemetryParams.query(Map.of("from", "-40d"), 50, now),
                "windows longer than 31 days are refused");
    }
}
