package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Copy application to workspace: an independent copy with its own workspace objects, Global ones assigned. */
class ApplicationCopierTest {

    private OwnershipTestDb db;
    private ApplicationCopier copier;
    private long alpha, beta, source, dataset, list, flow, app, page;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        copier = new ApplicationCopier(db.jdbc, new RowCopier(db.jdbc), db.ownership, db.access, db.usages,
                new ApplicationPlacement(db.jdbc, db.ownership, db.access), db.audit);
        alpha = db.workspace("alpha");
        beta = db.workspace("beta");
        source = db.datasource("Shared database");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), alpha, "admin");
        dataset = db.dataset("Orders", alpha, source);
        db.jdbc.update("INSERT INTO dataset_columns (dataset_id, name) VALUES (?, 'total')", dataset);
        list = db.mappingList("Status", alpha);
        db.jdbc.update("INSERT INTO mapping_items (mapping_list_id, source_value) VALUES (?, 'open')", list);
        flow = db.workflow("Approve", alpha, "[]");
        app = db.application("Sales", alpha);
        page = db.page(app, "{\"grid\":{\"datasetId\":" + dataset + ",\"mappingListId\":\"" + list + "\"},"
                + "\"button\":{\"workflowId\":" + flow + ",\"navigateTo\":\"/appbuilder/PAGE/view\"}}");
        db.jdbc.update("UPDATE appbuilder_page_version SET layout_json = REPLACE(layout_json, 'PAGE', ?) WHERE page_id = ?",
                String.valueOf(page), page);
        db.jdbc.update("INSERT INTO menu_items (title, path, application_id) VALUES ('Orders', ?, ?)",
                "/appbuilder/" + page + "/view", app);
        OwnershipTestDb.signIn("admin", "ADMIN");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("The copy gets its own pages, menu, dataset, list and workflow; the Global source is assigned")
    void copiesWhatTheApplicationUses() {
        Map<String, Object> result = copier.copy(app, beta, null);

        long copy = ((Number) result.get("applicationId")).longValue();
        assertEquals(List.of(beta), db.jdbc.queryForList(
                "SELECT workspace_id FROM workspace_applications WHERE application_id = ?", Long.class, copy));
        long newDataset = db.id("SELECT id FROM datasets WHERE name = 'Orders' AND workspace_id = ?", beta);
        long newList = db.id("SELECT id FROM mapping_lists WHERE name = 'Status' AND workspace_id = ?", beta);
        long newFlow = db.id("SELECT id FROM workflows WHERE name = 'Approve' AND workspace_id = ?", beta);
        long newPage = db.id("SELECT id FROM appbuilder_page WHERE application_id = ?", copy);
        String layout = db.jdbc.queryForObject("SELECT layout_json FROM appbuilder_page_version WHERE page_id = ?",
                String.class, newPage);
        assertTrue(layout.contains("\"datasetId\":" + newDataset), layout);
        assertTrue(layout.contains("\"mappingListId\":\"" + newList + "\""), "quoting is kept: " + layout);
        assertTrue(layout.contains("\"workflowId\":" + newFlow), layout);
        assertTrue(layout.contains("/appbuilder/" + newPage + "/view"), layout);
        assertEquals("/appbuilder/" + newPage + "/view", db.jdbc.queryForObject(
                "SELECT path FROM menu_items WHERE application_id = ?", String.class, copy));
        assertEquals(1, db.id("SELECT count(*) FROM dataset_columns WHERE dataset_id = ?", newDataset));
        assertEquals(1, db.id("SELECT count(*) FROM mapping_items WHERE mapping_list_id = ?", newList));
        assertEquals(Set.of(alpha, beta), db.ownership.assignedTo(OwnedKind.DATA_SOURCE, String.valueOf(source)));
        assertTrue(db.references.violations(ReferenceScanner.inLayout(layout), beta).isEmpty(),
                "the copied page only uses what its new workspace may use");
    }

    @Test
    @DisplayName("The original stays as it was")
    void originalIsUntouched() {
        copier.copy(app, beta, "Sales copy");
        String layout = db.jdbc.queryForObject("SELECT layout_json FROM appbuilder_page_version WHERE page_id = ?",
                String.class, page);
        assertTrue(layout.contains("\"datasetId\":" + dataset));
        assertEquals(alpha, db.id("SELECT workspace_id FROM datasets WHERE id = ?", dataset));
        assertEquals(List.of(alpha), db.jdbc.queryForList(
                "SELECT workspace_id FROM workspace_applications WHERE application_id = ?", Long.class, app));
    }

    @Test
    @DisplayName("A name the target already uses is refused, and so is a builder of only the target")
    void clashesAndAccessAreRefused() {
        db.dataset("Orders", beta, source);
        WorkspaceRuleViolation clash = assertThrows(WorkspaceRuleViolation.class, () -> copier.copy(app, beta, null));
        assertTrue(clash.getMessage().contains("Dataset \"Orders\""), clash.getMessage());

        db.builder(beta, "bea");
        OwnershipTestDb.signIn("bea", "BUILDER");
        long gamma = db.workspace("gamma");
        db.builder(gamma, "bea");
        assertThrows(WorkspaceAccessDenied.class, () -> copier.copy(app, gamma, null),
                "the builder does not build in the source workspace");
    }
}
