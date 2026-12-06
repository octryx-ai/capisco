package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** The one-time migration of an installation where workspaces were only navigation groups. */
class OwnershipMigrationTest {

    private OwnershipTestDb db;
    private OwnershipMigrationReport report;
    private OwnershipMigration migration;
    private long ops, sales, source, onlyOps, shared, flow, unused, appInBoth;

    @BeforeEach
    void fixture() {
        db = new OwnershipTestDb();
        report = new OwnershipMigrationReport(db.jdbc);
        migration = new OwnershipMigration(db.jdbc, db.ownership, db.usages, report);
        ops = db.workspace("ops");
        sales = db.workspace("sales");
        db.jdbc.update("UPDATE workspaces SET sort_order = 10 WHERE id = ?", ops);
        source = db.datasource("Main database");
        onlyOps = db.dataset("Machine states", null, source);
        shared = db.dataset("Alerts", null, source);
        flow = db.workflow("Approve order", null, "[{\"data\":{\"datasetName\":\"Alerts\"}}]");
        unused = db.mappingList("Old codes", null);
        long opsApp = db.application("Plant", ops);
        long salesApp = db.application("Shop", sales);
        appInBoth = db.application("Reports", sales, ops);
        db.page(opsApp, "{\"a\":{\"datasetId\":" + onlyOps + "},\"b\":{\"dataset\":\"Alerts\"}}");
        db.page(salesApp, "{\"button\":{\"workflowName\":\"Approve order\"}}");
        db.application("Unplaced");
    }

    @Test
    @DisplayName("Objects used by one workspace go to it, shared ones become Global and are assigned where used")
    void objectsGetOwners() {
        migration.run(null);

        assertEquals(ops, owner("datasets", onlyOps));
        assertEquals(sales, owner("workflows", flow), "used by the sales page only");
        assertNull(owner("datasets", shared), "used by ops directly and by sales through the workflow");
        assertEquals(Set.of(ops, sales), db.ownership.assignedTo(OwnedKind.DATASET, String.valueOf(shared)));
        assertNull(owner("mapping_lists", unused));
        assertEquals(Set.of(), db.ownership.assignedTo(OwnedKind.MAPPING_LIST, String.valueOf(unused)));
        assertEquals(Set.of(ops, sales), db.ownership.assignedTo(OwnedKind.DATA_SOURCE, String.valueOf(source)),
                "a data source stays Global and is assigned to every workspace using it");
        assertEquals(List.of("Machine states", "Alerts"), db.jdbc.queryForList(
                "SELECT name FROM datasets ORDER BY id", String.class), "nothing is renamed");
    }

    @Test
    @DisplayName("An application listed twice stays in the first workspace; the report names the others and gaps")
    @SuppressWarnings("unchecked")
    void applicationsGetOneWorkspaceAndTheReportExplains() {
        migration.run(null);

        assertEquals(List.of(ops), db.jdbc.queryForList(
                "SELECT workspace_id FROM workspace_applications WHERE application_id = ?", Long.class, appInBoth));
        Map<String, Object> latest = report.latest();
        assertEquals(true, latest.get("ran"));
        List<Map<String, Object>> apps = (List<Map<String, Object>>) latest.get("applications");
        Map<String, Object> reports = apps.stream().filter(a -> "Reports".equals(a.get("application"))).findFirst().orElseThrow();
        assertEquals("OPS", reports.get("workspace"));
        assertTrue(String.valueOf(reports.get("hint")).contains("SALES"), String.valueOf(reports.get("hint")));
        Map<String, Object> unplaced = apps.stream().filter(a -> "Unplaced".equals(a.get("application"))).findFirst().orElseThrow();
        assertTrue(String.valueOf(unplaced.get("hint")).contains("no workspace"));
    }

    @Test
    @DisplayName("An application listed in two workspaces goes to the one whose datasets its pages use most")
    @SuppressWarnings("unchecked")
    void applicationFollowsTheDatasetsItsPagesUse() {
        long orders = db.dataset("Orders", null, source);
        db.dataset("Returns", null, source);
        long shopAdmin = db.application("Shop admin", sales);
        db.page(shopAdmin, "{\"a\":{\"datasetId\":" + orders + "},\"b\":{\"dataset\":\"Returns\"}}");
        long insights = db.application("Insights", ops, sales);
        db.page(insights, "{\"x\":{\"datasetId\":" + orders + "},\"y\":{\"dataset\":\"Returns\"},"
                + "\"z\":{\"datasetId\":" + onlyOps + "}}");

        migration.run(null);

        assertEquals(List.of(sales), workspacesOf(insights), "two of its three datasets are used by sales, one by ops");
        Map<String, Object> line = ((List<Map<String, Object>>) report.latest().get("applications")).stream()
                .filter(a -> "Insights".equals(a.get("application"))).findFirst().orElseThrow();
        assertEquals("SALES", line.get("workspace"));
        assertTrue(String.valueOf(line.get("hint")).contains("OPS"), String.valueOf(line.get("hint")));
    }

    @Test
    @DisplayName("Without a dataset preference the workspace starting on one of its pages keeps it, else the first")
    void applicationFallsBackToTheStartPageThenTheFirstListing() {
        long board = db.application("Board", ops, sales);
        long boardPage = db.page(board, "{}");
        db.jdbc.update("UPDATE workspaces SET start_path = ? WHERE id = ?", "/appbuilder/" + boardPage + "/view", sales);
        long notes = db.application("Notes", ops, sales);

        migration.run(null);

        assertEquals(List.of(sales), workspacesOf(board), "sales opens on a page of Board");
        assertEquals(List.of(ops), workspacesOf(notes), "nothing else decides: the first listing keeps it");
    }

    @Test
    @DisplayName("The migration runs once: a second start changes nothing")
    void runsOnce() {
        migration.run(null);
        db.jdbc.update("UPDATE datasets SET workspace_id = NULL WHERE id = ?", onlyOps);
        migration.run(null);

        assertNull(owner("datasets", onlyOps));
        assertEquals(1, db.id("SELECT count(*) FROM workspace_migration_runs"));
    }

    private List<Long> workspacesOf(long application) {
        return db.jdbc.queryForList("SELECT workspace_id FROM workspace_applications WHERE application_id = ?",
                Long.class, application);
    }

    private Long owner(String table, long id) {
        return db.jdbc.queryForObject("SELECT workspace_id FROM " + table + " WHERE id = ?", Long.class, id);
    }
}
