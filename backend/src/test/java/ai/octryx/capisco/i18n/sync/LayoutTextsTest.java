package ai.octryx.capisco.i18n.sync;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Every text typed into the App Builder is found - and nothing that is not a text. */
class LayoutTextsTest {

    private static final String LAYOUT = """
            {"settings": {"title": "Case work"},
             "containers": [{"id": "tabs", "sectionTabs": "[{\\"id\\":\\"overview\\",\\"label\\":\\"Overview\\"}]",
               "components": [
                 {"id": "decision", "type": "recordsummary", "content": "Decision",
                  "properties": {"fields": "[{\\"field\\":\\"verdict\\",\\"label\\":\\"Final verdict\\"}]",
                                 "emptyText": "No decision yet", "sourceNotice": "{{queries.x.data[0].note}}",
                                 "queryName": "caseDecision"}},
                 {"id": "grid", "type": "aggrid", "content": "t:demo.ws.tickets",
                  "properties": {"columnConfigs": "{\\"amount\\":{\\"field\\":\\"amount\\",\\"title\\":\\"Amount\\"}}",
                                 "seriesLabels": "{\\"others\\":\\"Other orders\\"}"}},
                 {"id": "raw", "type": "html", "content": "<div>Not a text to translate</div>"},
                 {"id": "act", "type": "select", "properties": {"options": "[{\\"value\\":\\"MARK\\",\\"label\\":\\"Mark urgent\\"}]",
                                 "label": "Decide", "helpText": "123"}}]}]}
            """;

    @Test
    @DisplayName("Every text is found at a readable, stable place: widget, setting, and the item's own id in lists")
    void textsAreFoundAtTheirPlace() {
        Map<String, String> found = new LayoutTexts(new ObjectMapper()).of(LAYOUT).stream()
                .collect(Collectors.toMap(LayoutTexts.Found::location, LayoutTexts.Found::text, (a, b) -> a, java.util.TreeMap::new));
        // The same list is pinned in the frontend (layoutTranslation.test.ts) - both sides must build the same keys.
        assertEquals(new java.util.TreeMap<>(Map.of(
                "settings.title", "Case work",
                "tabs.sectionTabs.overview.label", "Overview",
                "decision.content", "Decision",
                "decision.fields.verdict.label", "Final verdict",
                "decision.emptyText", "No decision yet",
                "grid.columnConfigs.amount.title", "Amount",
                "grid.seriesLabels.others", "Other orders",
                "act.options.MARK.label", "Mark urgent",
                "act.label", "Decide")), found);
    }

    @Test
    @DisplayName("Bindings, existing keys, codes, numbers and HTML content are not texts")
    void nonTextsAreSkipped() {
        var texts = new LayoutTexts(new ObjectMapper()).of(LAYOUT).stream().map(LayoutTexts.Found::text).toList();
        assertFalse(texts.contains("{{queries.x.data[0].note}}"));
        assertFalse(texts.contains("t:demo.ws.tickets"));
        assertFalse(texts.contains("caseDecision"), "a query name is not a text setting");
        assertFalse(texts.contains("MARK"), "an option value is a code");
        assertFalse(texts.contains("123"));
        assertFalse(texts.stream().anyMatch(t -> t.contains("Not a text to translate")));
    }

    @Test
    @DisplayName("The key says where a text comes from: page, widget, setting")
    void pageKeysAreReadable() {
        assertEquals("page.demo-ticket-handling-v2.decision.fields.verdict.label",
                TextRegistry.pageKey("Demo Ticket Handling (v2)", "decision.fields.verdict.label"));
        assertEquals("page.uebersicht-gross.x.title", TextRegistry.pageKey("Übersicht Groß", "x.title"));
        assertEquals("list.demo-work-status.in_progress.display", TextRegistry.listKeyOf("DEMO Work Status", "in_progress.display"));
        String deep = TextRegistry.pageKey("p", "x".repeat(300));
        assertTrue(deep.length() <= 240, "a key fits the column");
    }
}
