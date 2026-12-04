package ai.octryx.capisco.appbuilder.chart;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The builder's JSON as the web layer reads it (Jackson 3, into a map) becomes the chart request -
 * a request the builder actually sends must not fail with a server error.
 */
class PreviewBodyTest {

    @Test
    @DisplayName(
            "A builder body read by the web mapper becomes a preview request with the description"
                + " as a tree")
    @SuppressWarnings("unchecked")
    void webBody() {
        String json =
                """
                {"datasetId": 17, "pageId": "227", "values": {"tenant": "70"}, "limit": 50,
                 "point": {"x": "2026-11-03T00:00:00", "groups": {"status": "cancelled"}},
                 "chart": {"version": 1, "metrics": [{"id": "tickets", "aggregate": "count"}],
                           "x": {"column": "received_at", "grain": "day"}}}""";
        Map<String, Object> body = JsonMapper.builder().build().readValue(json, Map.class);
        ChartQueryService.PreviewRequest r = PreviewBody.of(body);
        assertEquals(17L, r.datasetId());
        assertEquals(227L, r.pageId());
        assertEquals("day", r.chart().path("x").path("grain").asText());
        assertEquals("count", r.chart().path("metrics").get(0).path("aggregate").asText());
        assertEquals("70", r.values().get("tenant"));
        assertEquals("cancelled", r.point().groups().get("status"));
        assertEquals(50, r.limit());
    }

    @Test
    @DisplayName("Ids that are not numbers are refused")
    void badId() {
        assertThrows(
                IllegalArgumentException.class,
                () -> PreviewBody.of(Map.of("datasetId", "17; drop")));
    }
}
