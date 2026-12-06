package ai.octryx.capisco.workspace.ownership;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** An object may use only objects of its own workspace or Global objects assigned to it. */
class WorkspaceReferenceRulesTest {

    private OwnershipTestDb db;
    private long alpha;
    private long beta;
    private long source;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        alpha = db.workspace("alpha");
        beta = db.workspace("beta");
        source = db.datasource("Shared database");
        OwnershipTestDb.signIn("admin", "ADMIN");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A page layout naming another workspace's dataset (by id or by name) is refused")
    void crossWorkspaceDatasetIsRefused() {
        long foreign = db.dataset("Orders", beta, source);
        long app = db.application("Sales", alpha);
        long page = db.page(app, "{}");

        List<String> byId = db.references.violations(ReferenceScanner.inLayout(
                "{\"widgets\":[{\"datasetId\":" + foreign + "}]}"), db.ownership.workspaceOfPage(page));
        List<String> byName = db.references.violations(ReferenceScanner.inLayout(
                "{\"fields\":\"{\\\"datasetName\\\":\\\"Orders\\\"}\"}"), alpha);

        assertEquals(1, byId.size());
        assertTrue(byId.get(0).contains("belongs to workspace \"BETA\""), byId.get(0));
        assertEquals(1, byName.size(), "a name inside an escaped JSON string is found too");
    }

    @Test
    @DisplayName("Saving a workflow that runs another workspace's workflow is refused with a clear message")
    void crossWorkspaceSubWorkflowIsRefused() {
        long foreign = db.workflow("Close case", beta, "[]");
        WorkspaceRuleViolation refused = assertThrows(WorkspaceRuleViolation.class, () ->
                db.guard.ownerForNew(OwnedKind.WORKFLOW, "Escalate", alpha, false,
                        ReferenceScanner.inGraph("[{\"data\":{\"workflowId\":" + foreign + "}}]")));
        assertEquals("foreignReference", refused.code());
        assertTrue(refused.getMessage().contains("objects of workspace \"ALPHA\""), refused.getMessage());
        assertTrue(refused.getMessage().contains("Workflow \"Close case\" belongs to workspace \"BETA\""));
    }

    @Test
    @DisplayName("A Global data source is usable only where it is assigned")
    void globalNeedsAssignment() {
        var dataset = List.of(new ReferenceScanner.Reference(OwnedKind.DATA_SOURCE, String.valueOf(source), false));

        assertEquals(1, db.references.violations(dataset, alpha).size(), "not assigned yet");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), alpha, "admin");
        assertEquals(List.of(), db.references.violations(dataset, alpha));
        assertEquals(1, db.references.violations(dataset, beta).size(), "still not assigned to beta");
    }

    @Test
    @DisplayName("Own objects and assigned Global ones pass; unknown names are left to other checks")
    void allowedReferencesPass() {
        long own = db.dataset("Orders", alpha, source);
        long shared = db.mappingList("Countries", null);
        db.ownership.assign(OwnedKind.MAPPING_LIST, String.valueOf(shared), alpha, "admin");

        String layout = "{\"datasetId\":\"" + own + "\",\"mappingListId\":" + shared + ",\"datasetName\":\"Nowhere\"}";
        assertEquals(List.of(), db.references.violations(ReferenceScanner.inLayout(layout), alpha));
    }
}
