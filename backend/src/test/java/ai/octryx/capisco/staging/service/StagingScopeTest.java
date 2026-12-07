package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A scoped export holds the chosen applications and what they reference, and never makes a mirror delete. */
class StagingScopeTest {

    private static final String PAGE = "11111111-1111-1111-1111-111111111111";
    private static final String LINKED_PAGE = "22222222-2222-2222-2222-222222222222";
    private static final String OTHER_PAGE = "33333333-3333-3333-3333-333333333333";
    private static final String FLOW = "44444444-4444-4444-4444-444444444444";
    private static final String SUB_FLOW = "55555555-5555-5555-5555-555555555555";
    private static final String SOURCE = "66666666-6666-6666-6666-666666666666";
    private static final String OTHER_SOURCE = "77777777-7777-7777-7777-777777777777";
    private static final String DIALOG = "88888888-8888-8888-8888-888888888888";
    private static final String MENU_ROOT = "99999999-0000-0000-0000-000000000001";
    private static final String MENU_PLANT = "99999999-0000-0000-0000-000000000002";
    private static final String MENU_CHILD = "99999999-0000-0000-0000-000000000003";
    private static final String MENU_OTHER = "99999999-0000-0000-0000-000000000004";

    private static String json(Object... keyValues) {
        Map<String, Object> object = new TreeMap<>();
        for (int i = 0; i < keyValues.length; i += 2) object.put((String) keyValues[i], keyValues[i + 1]);
        try {
            return MAPPER.writeValueAsString(object);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static Map<String, String> fullExport() {
        Map<String, String> files = new TreeMap<>();
        files.put("applications/Plant.json", json("name", "Plant", "slug", "plant"));
        files.put("applications/Quality.json", json("name", "Quality", "slug", "quality"));
        files.put("pages/" + PAGE + ".json", json("uuid", PAGE, "name", "Overview", "applicationName", "Plant"));
        files.put("pages/layout/" + PAGE + ".json", json("pageUuid", PAGE, "layout",
                "{\"queries\":[{\"name\":\"machines\",\"datasetId\":\"Machines\"}],\"containers\":[{\"components\":["
                        + "{\"properties\":{\"workflowId\":\"" + FLOW + "\",\"requestDialogId\":\"" + DIALOG + "\","
                        + "\"navigateTo\":\"/appbuilder/" + LINKED_PAGE + "/view\"}}]}],\"themeId\":\"theme:Plant dark\"}"));
        files.put("pages/" + LINKED_PAGE + ".json", json("uuid", LINKED_PAGE, "name", "Detail", "applicationName", "Quality"));
        files.put("pages/layout/" + LINKED_PAGE + ".json", json("pageUuid", LINKED_PAGE, "layout", "{}"));
        files.put("pages/" + OTHER_PAGE + ".json", json("uuid", OTHER_PAGE, "name", "Audit", "applicationName", "Quality"));
        files.put("pages/layout/" + OTHER_PAGE + ".json", json("pageUuid", OTHER_PAGE, "layout", "{\"dataset\":\"Audits\"}"));
        files.put("menu/" + MENU_ROOT + ".json", json("uuid", MENU_ROOT, "title", "Operations"));
        files.put("menu/" + MENU_PLANT + ".json", json("uuid", MENU_PLANT, "title", "Plant", "parentUuid", MENU_ROOT,
                "applicationName", "Plant", "path", "/appbuilder/" + PAGE + "/view"));
        files.put("menu/" + MENU_CHILD + ".json", json("uuid", MENU_CHILD, "title", "Help", "parentUuid", MENU_PLANT));
        files.put("menu/" + MENU_OTHER + ".json", json("uuid", MENU_OTHER, "title", "Audit", "parentUuid", MENU_ROOT,
                "applicationName", "Quality"));
        files.put("workflows/" + FLOW + ".json", json("uuid", FLOW, "name", "Close order"));
        files.put("workflows/graph/" + FLOW + ".json", json("workflowUuid", FLOW, "nodes",
                "[{\"data\":{\"configuration\":{\"dataSourceId\":\"" + SOURCE + "\",\"workflowId\":\"" + SUB_FLOW + "\"}}}]"));
        files.put("workflows/" + SUB_FLOW + ".json", json("uuid", SUB_FLOW, "name", "Notify"));
        files.put("workflows/graph/" + SUB_FLOW + ".json", json("workflowUuid", SUB_FLOW, "nodes", "[]"));
        files.put("dialogs/" + DIALOG + ".json", json("uuid", DIALOG, "name", "Reason"));
        files.put("datasets/Machines.json", json("name", "Machines", "datasourceName", "plant-db"));
        files.put("datasets/Audits.json", json("name", "Audits", "datasourceName", "audit-db"));
        files.put("datasources/plant-db.json", json("name", "plant-db", "uuid", SOURCE, "connectionUrl", "${PLANT_DB_URL}",
                "username", "${PLANT_DB_USER}"));
        files.put("datasources/audit-db.json", json("name", "audit-db", "uuid", OTHER_SOURCE, "connectionUrl", "${AUDIT_DB_URL}"));
        files.put("environment/PLANT_DB_URL.json", json("name", "PLANT_DB_URL"));
        files.put("environment/PLANT_DB_USER.json", json("name", "PLANT_DB_USER"));
        files.put("environment/AUDIT_DB_URL.json", json("name", "AUDIT_DB_URL"));
        files.put("themes/Plant_dark.json", json("name", "Plant dark"));
        files.put("themes/Light.json", json("name", "Light"));
        files.put("roles/OPERATOR.json", json("roleName", "OPERATOR"));
        files.put("workspaces/operations.json", json("key", "operations", "name", "Operations", "applications", List.of("Plant")));
        files.put("workspaces/quality.json", json("key", "quality", "name", "Quality", "applications", List.of("Quality")));
        files.put("manifest.json", json("kinds", List.of("applications", "pages", "menu"), "failed", List.of("calendars")));
        return files;
    }

    private static final Set<String> PLANT_SCOPE = new TreeSet<>(List.of(
            "applications/Plant.json",
            "pages/" + PAGE + ".json", "pages/layout/" + PAGE + ".json",
            "pages/" + LINKED_PAGE + ".json", "pages/layout/" + LINKED_PAGE + ".json",
            "menu/" + MENU_ROOT + ".json", "menu/" + MENU_PLANT + ".json", "menu/" + MENU_CHILD + ".json",
            "workflows/" + FLOW + ".json", "workflows/graph/" + FLOW + ".json",
            "workflows/" + SUB_FLOW + ".json", "workflows/graph/" + SUB_FLOW + ".json",
            "dialogs/" + DIALOG + ".json", "datasets/Machines.json", "datasources/plant-db.json",
            "environment/PLANT_DB_URL.json", "environment/PLANT_DB_USER.json", "themes/Plant_dark.json",
            "manifest.json"));

    @Test
    @DisplayName("Applications bring their pages, menu entries and everything referenced, nothing else")
    void applicationScope() {
        Map<String, String> scoped = StagingScope.select(fullExport(), new StagingScope.Request(Set.of("plant"), null));

        assertEquals(PLANT_SCOPE, scoped.keySet());
    }

    @Test
    @DisplayName("A workspace brings itself and its applications")
    void workspaceScope() {
        Map<String, String> scoped = StagingScope.select(fullExport(), new StagingScope.Request(Set.of(), "operations"));

        Set<String> expected = new TreeSet<>(PLANT_SCOPE);
        expected.add("workspaces/operations.json");
        assertEquals(expected, scoped.keySet());
    }

    @Test
    @DisplayName("The scoped manifest covers no kind, so a mirroring import deletes nothing")
    void manifestCoversNothing() throws Exception {
        Map<String, String> scoped = StagingScope.select(fullExport(), new StagingScope.Request(Set.of("Plant"), null));
        JsonNode manifest = MAPPER.readTree(scoped.get("manifest.json"));

        assertEquals(0, manifest.path("kinds").size());
        assertEquals("[\"calendars\"]", manifest.path("failed").toString());
        assertEquals("Plant", manifest.path("scope").path("applications").get(0).asText());
        assertTrue(new ImportSurplus(null, null).coveredKinds(scoped).isEmpty());
    }

    @Test
    @DisplayName("Workflows run by name from grid action buttons and buttons come along with their sources")
    void workflowsByName() throws Exception {
        String assign = "aaaaaaaa-0000-0000-0000-000000000001";
        String escalate = "aaaaaaaa-0000-0000-0000-000000000002";
        String actionButtons = MAPPER.writeValueAsString(List.of(Map.of("id", "assign", "workflow", "assign RECORD")));
        String layout = MAPPER.writeValueAsString(Map.of("containers", List.of(Map.of("components", List.of(
                Map.of("properties", Map.of("actionButtons", actionButtons)),
                Map.of("properties", Map.of("mainAction", Map.of("workflowName", "Escalate"))))))));
        Map<String, String> files = fullExport();
        files.put("pages/layout/" + LINKED_PAGE + ".json", json("pageUuid", LINKED_PAGE, "layout", layout));
        files.put("workflows/" + assign + ".json", json("uuid", assign, "name", "Assign record"));
        files.put("workflows/graph/" + assign + ".json", json("workflowUuid", assign, "nodes",
                "[{\"data\":{\"configuration\":{\"dataSourceId\":\"" + OTHER_SOURCE + "\"}}}]"));
        files.put("workflows/" + escalate + ".json", json("uuid", escalate, "name", "Escalate"));
        files.put("workflows/graph/" + escalate + ".json", json("workflowUuid", escalate, "nodes", "[]"));

        Map<String, String> scoped = StagingScope.select(files, new StagingScope.Request(Set.of("Plant"), null));

        Set<String> expected = new TreeSet<>(PLANT_SCOPE);
        expected.addAll(List.of("workflows/" + assign + ".json", "workflows/graph/" + assign + ".json",
                "workflows/" + escalate + ".json", "workflows/graph/" + escalate + ".json",
                "datasources/audit-db.json", "environment/AUDIT_DB_URL.json"));
        assertEquals(expected, scoped.keySet());
    }

    @Test
    @DisplayName("Unknown applications or workspaces are refused by name")
    void unknownNamesAreRefused() {
        IllegalArgumentException app = assertThrows(IllegalArgumentException.class,
                () -> StagingScope.select(fullExport(), new StagingScope.Request(Set.of("Missing"), null)));
        assertEquals("Unknown application: Missing", app.getMessage());
        assertThrows(IllegalArgumentException.class,
                () -> StagingScope.select(fullExport(), new StagingScope.Request(Set.of(), "missing")));
    }

    @Test
    @DisplayName("A workspace brings its service targets with their calendar, its team snippets and event triggers")
    void workspaceTeamwork() {
        String escalate = "aaaaaaaa-0000-0000-0000-00000000e5c1";
        Map<String, String> files = fullExport();
        files.put("calendars/desk.json", json("uuid", "c1", "name", "Desk hours"));
        files.put("calendars/other.json", json("uuid", "c2", "name", "Other hours"));
        files.put("service-targets/operations__Standard.json", json("workspace", "operations", "ownerWorkspace", "operations",
                "name", "Standard", "definition", Map.of("calendar", "Desk hours", "targets", List.of())));
        files.put("snippets/operations__Greeting.json", json("workspace", "operations", "ownerWorkspace", "operations",
                "name", "Greeting", "body", "Hello"));
        files.put("snippets/quality__Audit.json", json("workspace", "quality", "ownerWorkspace", "quality",
                "name", "Audit", "body", "Audit"));
        files.put("workflows/" + escalate + ".json", json("uuid", escalate, "name", "Escalate"));
        files.put("event-triggers/operations__target.breached__x.json", json("workspace", "operations",
                "ownerWorkspace", "operations", "triggerType", "target.breached", "workflowUuid", escalate));

        Set<String> scoped = StagingScope.select(files, new StagingScope.Request(Set.of(), "operations")).keySet();

        assertTrue(scoped.containsAll(List.of("service-targets/operations__Standard.json", "calendars/desk.json",
                "snippets/operations__Greeting.json", "event-triggers/operations__target.breached__x.json",
                "workflows/" + escalate + ".json")), scoped.toString());
        assertTrue(!scoped.contains("calendars/other.json") && !scoped.contains("snippets/quality__Audit.json"));
    }
}
