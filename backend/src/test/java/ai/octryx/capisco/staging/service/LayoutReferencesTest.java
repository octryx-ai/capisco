package ai.octryx.capisco.staging.service;

import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The gap this closes: a page layout named its dataset by a local id, so an import wired every tile to whatever
 * dataset happened to carry that id on the target. It did not fail - it queried the wrong database.
 */
class LayoutReferencesTest {

    private static final Map<Long, String> NAMES = Map.of(8L, "shop_tickets", 9L, "shop_orders");
    private static final Map<String, Long> IDS = Map.of("shop_tickets", 8L, "shop_orders", 9L);

    @Test
    @DisplayName("the id leaves as a name and comes back as this environment's id")
    void roundTrip() {
        String here = "{\"dataset\":\"8\",\"type\":\"aggrid\"}";
        String inRepo = LayoutReferences.toNames(here, NAMES);
        assertEquals("{\"dataset\":\"shop_tickets\",\"type\":\"aggrid\"}", inRepo);
        // a target where the same dataset carries a different id
        assertEquals("{\"dataset\":\"77\",\"type\":\"aggrid\"}",
                LayoutReferences.toIds(inRepo, Map.of("shop_tickets", 77L)));
    }

    @Test
    @DisplayName("a number without quotes is the same statement")
    void withoutQuotes() {
        assertEquals("{\"dataset\":\"shop_orders\"}",
                LayoutReferences.toNames("{\"dataset\":9}", NAMES));
    }

    @Test
    @DisplayName("a repository that stores numeric ids stays exactly as it was")
    void oldRepositoryStays() {
        String previous = "{\"dataset\":\"8\"}";
        // The value is still numeric, so it is an id from an older export - and resolving it as a name would be
        // inventing a meaning it never had.
        assertEquals(previous, LayoutReferences.toIds(previous, IDS));
    }

    @Test
    @DisplayName("a dataset this environment does not have is reported, not guessed")
    void missingAreReported() {
        String layout = "{\"dataset\":\"does_not_exist\",\"a\":{\"dataset\":\"shop_orders\"}}";
        assertEquals(java.util.Set.of("does_not_exist"),
                LayoutReferences.missingNames(layout, IDS));
        // and it is left alone rather than pointed somewhere arbitrary
        assertTrue(LayoutReferences.toIds(layout, IDS).contains("\"does_not_exist\""));
    }

    @Test
    @DisplayName("every reference in a layout is translated, not only the first")
    void allOccurrences() {
        String here = "{\"a\":{\"dataset\":\"8\"},\"b\":{\"dataset\":\"9\"},\"c\":{\"dataset\":\"8\"}}";
        assertEquals("{\"a\":{\"dataset\":\"shop_tickets\"},\"b\":{\"dataset\":\"shop_orders\"},"
                + "\"c\":{\"dataset\":\"shop_tickets\"}}", LayoutReferences.toNames(here, NAMES));
    }

    @Test
    @DisplayName("an id the source no longer has is left as it stands")
    void unknownIdStays() {
        assertEquals("{\"dataset\":\"404\"}", LayoutReferences.toNames("{\"dataset\":\"404\"}", NAMES));
    }

    @Test
    @DisplayName("a name with a quote in it survives the round trip")
    void quoteInName() {
        Map<Long, String> tricky = Map.of(3L, "he said \"go\"");
        String inRepo = LayoutReferences.toNames("{\"dataset\":\"3\"}", tricky);
        assertEquals("{\"dataset\":\"he said \\\"go\\\"\"}", inRepo);
    }

    @Test
    @DisplayName("a layout without any dataset is untouched")
    void withoutReference() {
        String layout = "{\"type\":\"text\",\"value\":\"dataset\"}";
        assertEquals(layout, LayoutReferences.toNames(layout, NAMES));
        assertEquals(layout, LayoutReferences.toIds(layout, IDS));
    }

    // ---- workflows, page links, group lists, page routes ---------------------

    private static final String PAGE_A = "00000000-0000-4000-8000-000000000001";
    private static final String PAGE_B = "00000000-0000-4000-8000-000000000005";
    private static final String FLOW = "00000000-0000-4000-8000-000000000006";
    private static final String LIST = "00000000-0000-4000-8000-000000000003";

    /** A layout as stored at the source, with the shapes found in a real export. */
    private static String sourceLayout() {
        String fields = "{\\\"columns\\\": 1, \\\"workflowId\\\": \\\"124\\\"}";
        return "{\"queries\": [{\"params\": {\"workflow_id\": \"124\", \"tenant_id\": \"7\"}}],"
                + " \"items\": [{\"properties\": {\"startWorkflowId\": \"124\", \"detailPageId\": \"42\","
                + " \"modelsPageId\": \"210\", \"publishPageId\": \"42\", \"groupReferenceListId\": \"44\","
                + " \"formFields\": \"" + fields + "\","
                + " \"primaryNavigation\": \"[{\\\"path\\\": \\\"/appbuilder/42/view\\\"},"
                + " {\\\"path\\\": \\\"/appbuilder/210/edit?x=1\\\"}]\","
                + " \"empty\": {\"startWorkflowId\": \"\"}}}]}";
    }

    @Test
    @DisplayName("workflow, page and group-list ids and page routes leave as uuids and come back as the target's ids")
    void workflowsPagesListsAndRoutesRoundTrip() throws Exception {
        Map<Long, String> pages = Map.of(42L, PAGE_A, 210L, PAGE_B);
        Map<Long, String> flows = Map.of(124L, FLOW);
        String exported = ExportKinds.stableLayout(sourceLayout(), Map.of(), Map.of(44L, LIST),
                pages, Map.of(), flows);
        for (String id : new String[]{"\"124\"", "\"42\"", "\"210\"", "\"44\"", "/appbuilder/42", "/appbuilder/210"}) {
            assertTrue(!exported.contains(id), id + " left in " + exported);
        }
        assertTrue(exported.contains("\"workflow_id\": \"" + FLOW + "\""), exported);
        assertTrue(exported.contains("\\\"workflowId\\\": \\\"" + FLOW + "\\\""), exported);
        assertTrue(exported.contains("\"detailPageId\": \"" + PAGE_A + "\""), exported);
        assertTrue(exported.contains("\"groupReferenceListId\": \"" + LIST + "\""), exported);
        assertTrue(exported.contains("/appbuilder/" + PAGE_B + "/edit?x=1"), exported);
        assertTrue(exported.contains("\"tenant_id\": \"7\""), "a business value is not an id: " + exported);
        assertTrue(exported.contains("\"startWorkflowId\": \"\""), "an empty reference stays empty");
        var leaks = IdLeakCheck.find(Map.of("pages/layout/x.json",
                new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of("layout", exported))));
        assertTrue(leaks.isEmpty(), "nothing left for the leak check: " + leaks);

        // A target where everything carries other ids - the import's translation.
        Map<String, Long> pagesThere = Map.of(PAGE_A, 9042L, PAGE_B, 9210L);
        String there = LayoutReferences.mappingToIds(exported, Map.of(LIST, 944L));
        there = LayoutReferences.stableToIds(there, LayoutReferences.PAGE_KEYS, pagesThere, false);
        there = LayoutReferences.stableToIds(there, LayoutReferences.WORKFLOW_KEYS, Map.of(FLOW, 9124L), false);
        there = LayoutReferences.appbuilderPathsToIds(there, pagesThere);
        String expected = sourceLayout().replace("124", "9124").replace("42", "9042").replace("210", "9210")
                .replace("\"44\"", "\"944\"");
        assertEquals(expected, there);
    }

    @Test
    @DisplayName("a sub-workflow node's id is a number and comes back as one")
    void workflowNodeKeepsNumberForm() {
        String nodes = "[{\"id\": \"mark\", \"data\": {\"configuration\": {\"workflowId\": 103, \"dataSourceId\": 5}}}]";
        String exported = ExportKinds.stableNodes(nodes, Map.of(5L, "src-uuid"), Map.of(103L, FLOW));
        assertEquals("[{\"id\": \"mark\", \"data\": {\"configuration\": {\"workflowId\": \"" + FLOW
                + "\", \"dataSourceId\": \"src-uuid\"}}}]", exported);
        String there = LayoutReferences.stableToIds(exported, LayoutReferences.WORKFLOW_KEYS, Map.of(FLOW, 7L), true);
        assertEquals("[{\"id\": \"mark\", \"data\": {\"configuration\": {\"workflowId\": 7, \"dataSourceId\": \"src-uuid\"}}}]", there);
    }

    @Test
    @DisplayName("an older export with numeric ids and routes is imported exactly as before")
    void olderExportStaysAsItWas() {
        String old = sourceLayout();
        String there = LayoutReferences.stableToIds(old, LayoutReferences.PAGE_KEYS, Map.of(PAGE_A, 1L), false);
        there = LayoutReferences.stableToIds(there, LayoutReferences.WORKFLOW_KEYS, Map.of(FLOW, 1L), false);
        there = LayoutReferences.appbuilderPathsToIds(there, Map.of(PAGE_A, 1L));
        assertEquals(old, there);
    }

    @Test
    @DisplayName("page routes: only /appbuilder/<number>, unknown ids and uuids stay and are reported")
    void pageRoutes() {
        Map<Long, String> pages = Map.of(91L, PAGE_A);
        assertEquals("/appbuilder/" + PAGE_A + "/view?tenant_id=7",
                LayoutReferences.appbuilderPathsToUuids("/appbuilder/91/view?tenant_id=7", pages));
        assertEquals("/appbuilder/" + PAGE_A, LayoutReferences.appbuilderPathsToUuids("/appbuilder/91", pages));
        assertEquals("/appbuilder/query-library", LayoutReferences.appbuilderPathsToUuids("/appbuilder/query-library", pages));
        assertEquals("/appbuilder/91abc/view", LayoutReferences.appbuilderPathsToUuids("/appbuilder/91abc/view", pages));
        assertEquals("/appbuilder/77/view", LayoutReferences.appbuilderPathsToUuids("/appbuilder/77/view", pages),
                "an id with no page stays - and the leak check reports it");
        assertTrue(LayoutReferences.hasAppbuilderPageId("/appbuilder/77/view"));
        assertTrue(!LayoutReferences.hasAppbuilderPageId("/appbuilder/" + PAGE_A + "/view"));

        assertEquals("/appbuilder/5/view", LayoutReferences.appbuilderPathsToIds("/appbuilder/" + PAGE_A + "/view", Map.of(PAGE_A, 5L)));
        assertEquals("/appbuilder/" + PAGE_B + "/view", LayoutReferences.appbuilderPathsToIds("/appbuilder/" + PAGE_B + "/view", Map.of(PAGE_A, 5L)));
        assertEquals(java.util.Set.of(PAGE_B), LayoutReferences.unknownAppbuilderPages("/appbuilder/" + PAGE_B + "/view", Map.of(PAGE_A, 5L)));
    }

    @Test
    @DisplayName("a button's navigateTo page id leaves as a uuid and comes back as the target's id; a route stays")
    void navigateToTravelsByUuid() throws Exception {
        String layout = "{\"items\": [{\"id\": \"call-open\", \"properties\": {\"navigateTo\": \"234\","
                + " \"navigateOpenIn\": \"window\"}}, {\"id\": \"go\", \"properties\":"
                + " {\"navigateTo\": \"/orders/list\"}}]}";
        String exported = ExportKinds.stableLayout(layout, Map.of(), Map.of(),
                Map.of(234L, PAGE_A), Map.of(), Map.of());
        assertTrue(exported.contains("\"navigateTo\": \"" + PAGE_A + "\""), exported);
        assertTrue(exported.contains("\"navigateTo\": \"/orders/list\""), "a route stays: " + exported);
        var leaks = IdLeakCheck.find(Map.of("pages/layout/x.json",
                new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of("layout", exported))));
        assertTrue(leaks.isEmpty(), "nothing left for the leak check: " + leaks);

        // On the target the same page has the id 666.
        String there = LayoutReferences.stableToIds(exported, LayoutReferences.PAGE_KEYS, Map.of(PAGE_A, 666L), false);
        assertEquals(layout.replace("\"234\"", "\"666\""), there);
        assertTrue(LayoutReferences.brokenKey(there, "navigateTo", Map.of(), java.util.Set.of(666L)).isEmpty(),
                "a route is not a broken reference");
    }

    @Test
    @DisplayName("a navigateTo page id that could not be translated is reported as a leak")
    void numericNavigateToIsALeak() throws Exception {
        String layout = "{\"items\": [{\"properties\": {\"navigateTo\": \"234\"}}]}";
        var leaks = IdLeakCheck.find(Map.of("pages/layout/x.json",
                new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of("layout", layout))));
        assertTrue(!leaks.isEmpty(), "a bare page id must not leave unnoticed");
    }
}
