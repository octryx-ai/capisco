package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Workspaces travel by key with their applications by name; importing twice changes nothing. */
class StagingWorkspacesTest {

    private static JdbcTemplate database(String... applications) {
        JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:ws_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1"));
        jdbc.execute("CREATE TABLE applications (id BIGINT PRIMARY KEY, name VARCHAR(100))");
        jdbc.execute("CREATE TABLE workspaces (id BIGINT AUTO_INCREMENT PRIMARY KEY, workspace_key VARCHAR(40) UNIQUE, "
                + "name VARCHAR(80), description VARCHAR(1000), icon VARCHAR(40), color VARCHAR(7), sort_order INT, built_in BOOLEAN, "
                + "start_path VARCHAR(255), theme VARCHAR(4000))");
        jdbc.execute("CREATE TABLE workspace_applications (workspace_id BIGINT, application_id BIGINT, position INT)");
        for (int i = 0; i < applications.length; i++) {
            jdbc.update("INSERT INTO applications VALUES (?, ?)", 100 + i * 7, applications[i]);
        }
        return jdbc;
    }

    private static Map<String, JsonNode> exported(JdbcTemplate source) throws Exception {
        Map<String, String> files = new TreeMap<>();
        new StagingWorkspaces(source).collect(files, new HashSet<>());
        Map<String, JsonNode> out = new TreeMap<>();
        for (var e : files.entrySet()) out.put(e.getKey(), MAPPER.readTree(e.getValue()));
        return out;
    }

    @Test
    @DisplayName("Export and import keep key, texts and the application order; a second import is unchanged")
    void roundTrip() throws Exception {
        JdbcTemplate source = database("Plant", "Quality");
        source.update("INSERT INTO workspaces (workspace_key, name, description, icon, color, sort_order, built_in) "
                + "VALUES ('operations', 'Operations', 'Daily work', 'Factory', '#0f766e', 20, false), "
                + "('administration', 'Administration', null, 'Settings', '#475569', 10000, true)");
        long operations = source.queryForObject("SELECT id FROM workspaces WHERE workspace_key = 'operations'", Long.class);
        source.update("INSERT INTO workspace_applications VALUES (?, 107, 0), (?, 100, 1)", operations, operations);

        Map<String, JsonNode> files = exported(source);
        assertEquals(List.of("workspaces/operations.json"), new ArrayList<>(files.keySet()), "the built-in one stays home");
        JsonNode file = files.get("workspaces/operations.json");
        assertEquals("[\"Quality\",\"Plant\"]", file.path("applications").toString());

        JdbcTemplate target = database("Quality", "Plant", "Spare");
        StagingWorkspaces importer = new StagingWorkspaces(target);
        List<String> hints = new ArrayList<>();
        assertEquals("new", importer.compare(file).verdict());
        assertEquals("created", importer.apply(file, hints));
        assertEquals(Map.of("NAME", "Operations", "ICON", "Factory", "COLOR", "#0f766e", "SORT_ORDER", 20),
                Map.copyOf(target.queryForMap("SELECT name, icon, color, sort_order FROM workspaces WHERE workspace_key = 'operations'")));
        assertEquals(List.of("Quality", "Plant"), target.queryForList("SELECT a.name FROM workspace_applications wa "
                + "JOIN applications a ON a.id = wa.application_id ORDER BY wa.position", String.class));

        assertEquals("unchanged", importer.apply(file, hints));
        assertEquals("unchanged", importer.compare(file).verdict());
        assertTrue(hints.isEmpty(), hints.toString());
    }

    @Test
    @DisplayName("The workspace theme travels with it, cleaned on import; a changed theme is shown and applied")
    void themeTravels() throws Exception {
        JdbcTemplate source = database("Plant");
        source.update("INSERT INTO workspaces (workspace_key, name, icon, color, sort_order, built_in, theme) VALUES "
                + "('operations', 'Operations', 'Factory', '#0f766e', 20, false, ?)",
                "{\"accent\":\"#ad630e\",\"headerBackground\":\"#1f2933\",\"mode\":\"dark\"}");
        JsonNode file = exported(source).get("workspaces/operations.json");
        assertEquals("#ad630e", file.path("theme").path("accent").asText());
        assertEquals("dark", file.path("theme").path("mode").asText());

        JdbcTemplate target = database("Plant");
        StagingWorkspaces importer = new StagingWorkspaces(target);
        importer.apply(file, new ArrayList<>());
        assertEquals("{\"accent\":\"#ad630e\",\"headerBackground\":\"#1f2933\",\"mode\":\"dark\"}",
                target.queryForObject("SELECT theme FROM workspaces", String.class));

        JsonNode hostile = MAPPER.readTree("{\"key\":\"operations\",\"name\":\"Operations\",\"icon\":\"Factory\","
                + "\"color\":\"#0f766e\",\"sortOrder\":20,\"applications\":[\"Plant\"],"
                + "\"theme\":{\"accent\":\"#ABC\",\"pageBackground\":\"url(javascript:alert(1))\",\"unknown\":\"#000000\"}}");
        assertEquals("changed", importer.compare(hostile).verdict());
        assertEquals("changed", importer.apply(hostile, new ArrayList<>()));
        assertEquals("{\"accent\":\"#aabbcc\"}", target.queryForObject("SELECT theme FROM workspaces", String.class));
    }

    @Test
    @DisplayName("A changed workspace is updated in place; missing applications are named; built-in ones are left alone")
    void updateAndGuards() throws Exception {
        JdbcTemplate target = database("Plant");
        StagingWorkspaces importer = new StagingWorkspaces(target);
        List<String> hints = new ArrayList<>();
        JsonNode first = MAPPER.readTree("{\"key\":\"operations\",\"name\":\"Operations\",\"applications\":[\"Plant\"]}");
        JsonNode renamed = MAPPER.readTree("{\"key\":\"operations\",\"name\":\"Shop floor\",\"applications\":[\"Plant\",\"Missing\"]}");

        importer.apply(first, hints);
        assertEquals("changed", importer.apply(renamed, hints));
        assertEquals(1, target.queryForObject("SELECT count(*) FROM workspaces", Integer.class));
        assertEquals("Shop floor", target.queryForObject("SELECT name FROM workspaces", String.class));
        assertEquals(List.of("workspaces/operations.json: application 'Missing' is not here"), hints);

        target.update("INSERT INTO workspaces (workspace_key, name, icon, color, sort_order, built_in) "
                + "VALUES ('administration', 'Administration', 'Settings', '#475569', 10000, true)");
        JsonNode admin = MAPPER.readTree("{\"key\":\"administration\",\"name\":\"Taken over\",\"applications\":[]}");
        assertEquals("skipped", importer.apply(admin, hints));
        assertEquals("Administration", target.queryForObject(
                "SELECT name FROM workspaces WHERE workspace_key = 'administration'", String.class));
    }

    @Test
    @DisplayName("The start path travels with the workspace; a change is shown and applied, an outside address is dropped")
    void startPathTravels() throws Exception {
        JdbcTemplate source = database("Plant");
        source.update("INSERT INTO workspaces (workspace_key, name, icon, color, sort_order, built_in, start_path) "
                + "VALUES ('operations', 'Operations', 'Factory', '#0f766e', 20, false, '/page/12')");
        JsonNode file = exported(source).get("workspaces/operations.json");
        assertEquals("/page/12", file.path("startPath").asText());

        JdbcTemplate target = database("Plant");
        StagingWorkspaces importer = new StagingWorkspaces(target);
        List<String> hints = new ArrayList<>();
        assertEquals("created", importer.apply(file, hints));
        assertEquals("/page/12", target.queryForObject("SELECT start_path FROM workspaces", String.class));

        JsonNode moved = MAPPER.readTree(file.toString().replace("/page/12", "/apps/plant/cockpit"));
        assertEquals(List.of("start_path: /page/12 -> /apps/plant/cockpit"), importer.compare(moved).fields());
        assertEquals("changed", importer.apply(moved, hints));
        assertEquals("/apps/plant/cockpit", target.queryForObject("SELECT start_path FROM workspaces", String.class));

        JsonNode outside = MAPPER.readTree(file.toString().replace("/page/12", "//elsewhere.example/x"));
        assertEquals("changed", importer.apply(outside, hints));
        assertNull(target.queryForObject("SELECT start_path FROM workspaces", String.class));
    }

    @Test
    @DisplayName("A start path to a page leaves with the page uuid and arrives with the target's page id")
    void startPageTravelsByUuid() throws Exception {
        String uuid = "0f0e0d0c-0b0a-4000-8000-000000000001";
        JdbcTemplate source = database("Plant");
        source.execute("CREATE TABLE appbuilder_page (id BIGINT PRIMARY KEY, uuid VARCHAR(36))");
        source.update("INSERT INTO appbuilder_page VALUES (12, ?)", uuid);
        source.update("INSERT INTO workspaces (workspace_key, name, icon, color, sort_order, built_in, start_path) "
                + "VALUES ('operations', 'Operations', 'Factory', '#0f766e', 20, false, '/appbuilder/12/view')");
        JsonNode file = exported(source).get("workspaces/operations.json");
        assertEquals("/appbuilder/" + uuid + "/view", file.path("startPath").asText());

        JdbcTemplate target = database("Plant");
        target.execute("CREATE TABLE appbuilder_page (id BIGINT PRIMARY KEY, uuid VARCHAR(36))");
        target.update("INSERT INTO appbuilder_page VALUES (40, ?)", uuid);
        StagingWorkspaces importer = new StagingWorkspaces(target);
        List<String> hints = new ArrayList<>();
        assertEquals("created", importer.apply(file, hints));
        assertEquals("/appbuilder/40/view", target.queryForObject("SELECT start_path FROM workspaces", String.class));
        assertEquals("unchanged", importer.compare(file).verdict());
        assertTrue(hints.isEmpty(), hints.toString());

        target.update("DELETE FROM appbuilder_page");
        target.update("DELETE FROM workspaces");
        assertEquals("created", importer.apply(file, hints));
        assertEquals(List.of("workspaces/operations.json: start path routes to a page not found here [" + uuid + "]"),
                hints);
    }
}
