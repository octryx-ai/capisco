package ai.octryx.capisco.stage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Stages: an add-on whose backend runs only on non-prod (for example an add-on still in preview) is marked so - staged
 * to prod it arrives, but does not exist there at run time.
 */
class StageTest {

    @Test
    @DisplayName(
            "A marker names the stages; unmarked is everywhere; marked without APP_STAGE is"
                + " nowhere")
    void markers() {
        assertTrue(StageService.allows(null, "prod"));
        assertTrue(StageService.allows("", ""));
        assertTrue(StageService.allows("non-prod", "non-prod"));
        assertTrue(StageService.allows("Non-Prod, test", "non-prod"));
        assertFalse(StageService.allows("non-prod", "prod"));
        // a forgotten APP_STAGE must not switch on what is not ready
        assertFalse(StageService.allows("non-prod", ""));
    }

    @Test
    @DisplayName(
            "On prod a non-prod tab goes with its components; containers, components and queries"
                + " too")
    void layoutOnProd() throws Exception {
        JsonNode layout =
                new ObjectMapper()
                        .readTree(
                                """
{"queries":[{"name":"tickets","sql":"SELECT 1"},{"name":"ticketPreview","sql":"SELECT 2","stages":"non-prod"}],
 "containers":[
  {"id":"ticket","sectionTabs":"[{\\"id\\":\\"overview\\",\\"label\\":\\"Overview\\"},\
  {\\"id\\":\\"preview\\",\\"label\\":\\"Preview\\",\\"stages\\":\\"non-prod\\"}]",
   "defaultSectionTab":"preview",
   "components":[{"id":"o","type":"text","properties":{"sectionTab":"overview"}},
                 {"id":"w","type":"aggrid","properties":{"sectionTab":"preview","query":"SELECT 3"}},
                 {"id":"x","type":"button","properties":{"stages":"non-prod"}}]},
  {"id":"detail-preview","stages":"non-prod","components":[{"id":"q","type":"image","properties":{}}]}]}""");
        JsonNode prod = LayoutStages.strip(layout, m -> StageService.allows(m, "prod"));
        assertEquals("tickets", prod.path("queries").get(0).path("name").asText());
        assertEquals(1, prod.path("queries").size());
        assertEquals(1, prod.path("containers").size());
        JsonNode c = prod.path("containers").get(0);
        assertEquals(1, c.path("components").size());
        assertEquals("o", c.path("components").get(0).path("id").asText());
        assertFalse(c.path("sectionTabs").asText().contains("preview"));
        assertEquals("overview", c.path("defaultSectionTab").asText());
        // on non-prod everything stays
        JsonNode np = LayoutStages.strip(layout, m -> StageService.allows(m, "non-prod"));
        assertEquals(layout, np);
    }

    @Test
    @DisplayName(
            "A funnel's own stages are its steps, not a stage marker; appStages marks a widget")
    void funnelStepsAreNoMarker() throws Exception {
        JsonNode layout =
                new ObjectMapper()
                        .readTree(
                                """
{"containers": [{"id": "c", "components": [
  {"id": "funnel", "type": "funnel", "properties": {"stages": "[{\\"field\\": \\"requests\\", \\"label\\": \\"Requests\\"}]"}},
  {"id": "np-only", "type": "text", "properties": {"appStages": "non-prod"}},
  {"id": "legacy", "type": "text", "properties": {"stages": "non-prod"}}]}]}""");
        JsonNode prod = LayoutStages.strip(layout, m -> StageService.allows(m, "prod"));
        assertEquals("funnel", prod.at("/containers/0/components/0/id").asText());
        assertEquals(1, prod.at("/containers/0/components").size());
        JsonNode np = LayoutStages.strip(layout, m -> StageService.allows(m, "non-prod"));
        assertEquals(3, np.at("/containers/0/components").size());
    }
}
