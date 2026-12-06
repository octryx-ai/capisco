package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** An import into one workspace changes only that workspace; Global objects others use are not overwritten. */
class WorkspaceImportPlannerTest {

    private static final String ALERTS_UUID = "11111111-1111-1111-1111-111111111111";
    private static final String PAGE_UUID = "22222222-2222-2222-2222-222222222222";

    private OwnershipTestDb db;
    private WorkspaceImportPlanner planner;
    private GlobalImportConflicts globals;
    private long alpha, source, alerts;
    private String sourceUuid;

    @BeforeEach
    void packAIsInstalled() {
        db = new OwnershipTestDb();
        globals = new GlobalImportConflicts(db.jdbc, db.ownership, db.usages);
        planner = new WorkspaceImportPlanner(db.jdbc, globals);
        alpha = db.workspace("alpha");
        source = db.datasource("Shared DB");
        sourceUuid = db.jdbc.queryForObject("SELECT uuid FROM datasources WHERE id = ?", String.class, source);
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), alpha, "admin");
        alerts = db.dataset("Alerts", alpha, source);
        db.jdbc.update("UPDATE datasets SET uuid = ? WHERE id = ?", ALERTS_UUID, alerts);
        long plant = db.application("Plant", alpha);
        long page = db.page(plant, "{\"dataset\":\"Alerts\"}");
        db.jdbc.update("UPDATE appbuilder_page SET uuid = ? WHERE id = ?", PAGE_UUID, page);
    }

    private Map<String, String> packB(String sourceHost) {
        Map<String, String> files = new TreeMap<>();
        files.put("workspaces/beta.json", "{\"key\":\"beta\",\"name\":\"Beta\",\"applications\":[\"Shop\"]}");
        files.put("applications/Shop.json", "{\"name\":\"Shop\"}");
        files.put("datasets/Alerts.json", "{\"name\":\"Alerts\",\"uuid\":\"" + ALERTS_UUID + "\",\"datasourceName\":\"Shared DB\"}");
        files.put("pages/" + PAGE_UUID + ".json", "{\"uuid\":\"" + PAGE_UUID + "\",\"applicationName\":\"Shop\"}");
        files.put("pages/layout/" + PAGE_UUID + ".json", "{\"pageUuid\":\"" + PAGE_UUID + "\",\"layout\":\"{}\"}");
        files.put("datasources/Shared_DB.json", sourceFile(sourceHost));
        return files;
    }

    private String sourceFile(String host) {
        return "{\"name\":\"Shared DB\",\"uuid\":\"" + sourceUuid + "\",\"host\":\"" + host + "\"}";
    }

    private Map<String, String> here(String host) {
        return Map.of("datasources/Shared_DB.json", sourceFile(host));
    }

    @Test
    @DisplayName("Pack B's \"Alerts\" and page become beta's own; pack A's dataset and page are not matched")
    void importOfPackBLeavesPackAUntouched() {
        WorkspaceImportPlan plan = planner.plan(packB("db-host"),
                new WorkspaceImportPlan.Request(null, Map.of(), true, here("db-host")), false);

        long beta = db.id("SELECT id FROM workspaces WHERE workspace_key = 'beta'");
        assertEquals(beta, plan.workspaceId(), "the missing target workspace is created");
        String alertsFile = plan.files().get("datasets/Alerts.json");
        assertFalse(alertsFile.contains(ALERTS_UUID), "alpha's uuid is replaced in the bundle: " + alertsFile);
        String newPage = WorkspaceImportPlanner.derived("beta", PAGE_UUID);
        assertTrue(plan.files().containsKey("pages/" + newPage + ".json"));
        assertTrue(plan.files().get("pages/layout/" + newPage + ".json").contains(newPage));
        assertFalse(plan.files().keySet().stream().anyMatch(p -> p.contains(PAGE_UUID)));

        String clause = plan.scope().ownerClause("datasets/Alerts.json");
        assertEquals("workspace_id = " + beta, clause);
        assertEquals(List.of(), db.jdbc.queryForList("SELECT id FROM datasets WHERE name = 'Alerts' AND " + clause,
                Long.class), "the import's lookup cannot reach alpha's dataset");
        assertEquals(alpha, db.id("SELECT workspace_id FROM datasets WHERE uuid = ?", ALERTS_UUID));
        assertTrue(plan.scope().narrow("SELECT id FROM datasets WHERE name = :w").contains("workspace_id = " + beta));
    }

    @Test
    @DisplayName("Importing the same bundle again finds what the first import created")
    void reimportIsStable() {
        Map<String, String> bundle = packB("db-host");
        var request = new WorkspaceImportPlan.Request(null, Map.of(), true, here("db-host"));
        String first = planner.plan(bundle, request, false).files().get("datasets/Alerts.json");
        String second = planner.plan(bundle, request, false).files().get("datasets/Alerts.json");
        assertEquals(first, second);
    }

    @Test
    @DisplayName("A Global data source that differs while alpha uses it is a conflict, kept by default")
    void globalConflictIsKeptByDefault() {
        WorkspaceImportPlan plan = planner.plan(packB("other-host"),
                new WorkspaceImportPlan.Request(null, Map.of(), true, here("db-host")), true);

        assertEquals(1, plan.conflicts().size());
        var conflict = plan.conflicts().get(0);
        assertEquals("datasources/Shared_DB.json", conflict.path());
        assertEquals(List.of("ALPHA"), conflict.affectedWorkspaces());
        assertEquals(GlobalImportConflicts.KEEP, conflict.decision());
        assertFalse(plan.files().containsKey("datasources/Shared_DB.json"), "kept: the file is not played in");
        assertTrue(plan.differences().stream().anyMatch(d -> "conflict".equals(d.verdict())));
    }

    @Test
    @DisplayName("Only an administrator may overwrite the Global object; equal content is no conflict at all")
    void overwriteNeedsAnAdministrator() {
        var decisions = Map.of("datasources/Shared_DB.json", "OVERWRITE");
        WorkspaceImportPlan admin = planner.plan(packB("other-host"),
                new WorkspaceImportPlan.Request(null, decisions, true, here("db-host")), true);
        WorkspaceImportPlan builder = planner.plan(packB("other-host"),
                new WorkspaceImportPlan.Request(null, decisions, false, here("db-host")), true);
        WorkspaceImportPlan equal = planner.plan(packB("db-host"),
                new WorkspaceImportPlan.Request(null, Map.of(), true, here("db-host")), true);

        assertTrue(admin.files().containsKey("datasources/Shared_DB.json"));
        assertEquals(GlobalImportConflicts.OVERWRITE, admin.conflicts().get(0).decision());
        assertFalse(builder.files().containsKey("datasources/Shared_DB.json"));
        assertTrue(builder.notes().stream().anyMatch(n -> n.contains("only an administrator")));
        assertEquals(List.of(), equal.conflicts());
    }

    @Test
    @DisplayName("After the import the Global objects of the bundle are assigned to the target workspace")
    void globalsAreAssigned() {
        Map<String, String> bundle = packB("db-host");
        WorkspaceImportPlan plan = planner.plan(bundle,
                new WorkspaceImportPlan.Request(null, Map.of(), true, here("db-host")), false);
        globals.assign(plan, bundle, "admin");
        assertEquals(Set.of(alpha, plan.workspaceId()),
                db.ownership.assignedTo(OwnedKind.DATA_SOURCE, String.valueOf(source)));
    }

    @Test
    @DisplayName("A bundle with several workspaces and no target is imported as before")
    void severalWorkspacesMeanNoScope() {
        Map<String, String> files = new TreeMap<>(packB("db-host"));
        files.put("workspaces/gamma.json", "{\"key\":\"gamma\",\"name\":\"Gamma\"}");
        WorkspaceImportPlan plan = planner.plan(files, WorkspaceImportPlan.Request.none(), true);
        assertNull(plan.scope());
        assertEquals(files, plan.files());
    }
}
