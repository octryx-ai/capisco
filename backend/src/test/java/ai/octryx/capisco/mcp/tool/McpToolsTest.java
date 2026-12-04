package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** The two places where the MCP tools do work of their own: page operations and placeholder filling. */
class McpToolsTest {

    static final ObjectMapper JSON = new ObjectMapper();

    @Test
    @DisplayName("update_page operations change exactly what they name and refuse ambiguity")
    void pageOperations() throws Exception {
        ObjectNode layout = (ObjectNode) JSON.readTree("""
            {"settings":{"title":"Old"},"queries":[{"name":"q","sql":"SELECT 1"}],"keep":{"x":1},
             "containers":[{"id":"c1","components":[{"id":"t1","type":"text","content":"a",
               "properties":{"variant":"muted"}},{"id":"card","type":"card","components":[{"id":"g1","type":"aggrid"}]}]}]}""");
        PageLayoutOps.apply(layout, JSON.readTree("""
            [{"op":"add_component","containerId":"c1","component":{"id":"h1","type":"heading","content":"Title"}},
             {"op":"update_component","componentId":"g1","setProperties":{"queryName":"q","pageSize":"20"}},
             {"op":"update_component","componentId":"t1","set":{"content":"b"},"setProperties":{"variant":null}},
             {"op":"upsert_query","query":{"name":"q","sql":"SELECT 2"}},
             {"op":"upsert_query","query":{"name":"q2","sql":"SELECT 3"}},
             {"op":"set_settings","settings":{"title":"New"}},
             {"op":"remove_component","componentId":"h1"}]"""));
        assertEquals("q", layout.at("/containers/0/components/1/components/0/properties/queryName").asText(), "nested component found");
        assertEquals("b", layout.at("/containers/0/components/0/content").asText());
        assertFalse(layout.at("/containers/0/components/0/properties").has("variant"), "null removes a key");
        assertEquals("SELECT 2", layout.at("/queries/0/sql").asText());
        assertEquals(2, layout.get("queries").size());
        assertEquals("New", layout.at("/settings/title").asText());
        assertEquals(2, layout.at("/containers/0/components").size(), "h1 added and removed again");
        assertEquals(1, layout.at("/keep/x").asInt(), "unknown keys survive");
        assertThrows(IllegalArgumentException.class, () -> PageLayoutOps.apply(layout,
                JSON.readTree("[{\"op\":\"add_component\",\"containerId\":\"c1\",\"component\":{\"id\":\"g1\",\"type\":\"text\"}}]")),
                "an id that exists anywhere on the page is refused");
        assertThrows(IllegalArgumentException.class, () -> PageLayoutOps.apply(layout,
                JSON.readTree("[{\"op\":\"update_component\",\"componentId\":\"nope\",\"set\":{}}]")));
        assertThrows(IllegalArgumentException.class, () -> PageLayoutOps.apply(layout, JSON.readTree("[{\"op\":\"rename\"}]")));
    }

    @Test
    @DisplayName("check_page finds every workflow a page starts, also inside properties stored as JSON strings")
    void workflowNames() throws Exception {
        var layout = JSON.readTree("""
            {"containers":[{"id":"c","components":[
              {"id":"b1","type":"button","properties":{"mainAction":{"workflowName":"ticket_close"}}},
              {"id":"b2","type":"button","events":{"onClick":[{"actionType":"runWorkflow","config":{"workflowName":"notify"}}]}},
              {"id":"g","type":"aggrid","properties":{"actionButtons":"[{\\"actionType\\":\\"workflow\\",\\"workflow\\":\\"mark\\"}]"}},
              {"id":"f","type":"formbuilder","properties":{"schema":"{\\"workflowName\\":\\"feedback\\"}"}},
              {"id":"x","type":"button","properties":{"mainAction":{"workflowName":"{{vars.chosen}}"}}}]}]}""");
        assertEquals(java.util.Set.of("ticket_close", "notify", "mark", "feedback"), PageLayoutOps.workflowNames(layout),
                "bindings ({{...}}) are not names");
    }

    @Test
    @DisplayName("test_query fills placeholders like the browser, quote-safe, and names missing values")
    void placeholders() throws Exception {
        TranslationEntry yes = new TranslationEntry();
        yes.setTranslationValue("It's yes");
        TranslationRepository repo = (TranslationRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{TranslationRepository.class},
                (p, m, a) -> "findByLanguageCodeAndNamespaceAndTranslationKey".equals(m.getName())
                        ? ("q.yes".equals(a[2]) ? Optional.of(yes) : Optional.empty()) : null);
        DataTools tools = new DataTools(null, repo, null);
        String sql = tools.fill("SELECT '${t:q.yes}' AS a, ${param.n} AS n, ${param.s} AS s, '${input.q}' AS q, '${user.language}' AS l",
                JSON.readTree("{\"param.n\":\"42\",\"param.s\":\"O'Brien\",\"input.q\":\"x\"}"));
        assertEquals("SELECT 'It''s yes' AS a, 42 AS n, 'O''Brien' AS s, 'x' AS q, 'en' AS l", sql);
        var missing = assertThrows(IllegalArgumentException.class, () -> tools.fill("SELECT ${param.ticket_id}", JSON.readTree("{}")));
        assertTrue(missing.getMessage().contains("param.ticket_id"));
        assertThrows(IllegalArgumentException.class, () -> tools.fill("SELECT '{{queries.x.data}}'", null));
    }
}
