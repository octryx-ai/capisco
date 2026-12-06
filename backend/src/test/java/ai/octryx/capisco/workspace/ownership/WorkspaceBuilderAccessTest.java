package ai.octryx.capisco.workspace.ownership;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Builders build only in their workspaces; Global objects and workspaces stay with administrators. */
class WorkspaceBuilderAccessTest {

    private OwnershipTestDb db;
    private OwnershipMoves moves;
    private long alpha;
    private long beta;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        moves = new OwnershipMoves(db.ownership, db.access, db.usages, db.references, db.audit);
        alpha = db.workspace("alpha");
        beta = db.workspace("beta");
        db.builder(alpha, "bea");
        OwnershipTestDb.signIn("bea", "USER", "BUILDER");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A builder builds in their workspace and nowhere else; the client's workspace is only a wish")
    void builderIsConfinedToTheirWorkspace() {
        assertEquals(Set.of(alpha), db.access.builderWorkspaces());
        assertEquals(alpha, db.guard.ownerForNew(OwnedKind.WORKFLOW, "Notify", null, false, List.of()),
                "without a wish the builder's only workspace is taken");
        assertThrows(WorkspaceAccessDenied.class, () ->
                db.guard.ownerForNew(OwnedKind.WORKFLOW, "Notify", beta, false, List.of()));
    }

    @Test
    @DisplayName("A builder can neither read, change, run-test nor delete another workspace's workflow")
    void builderIsBlockedFromAnotherWorkspacesWorkflow() {
        long foreign = db.workflow("Close case", beta, "[]");

        assertThrows(WorkspaceAccessDenied.class, () -> db.guard.checkRead(OwnedKind.WORKFLOW, foreign, beta));
        assertThrows(WorkspaceAccessDenied.class, () ->
                db.guard.checkUpdate(OwnedKind.WORKFLOW, foreign, beta, "Close case", List.of()));
        assertThrows(WorkspaceAccessDenied.class, () -> db.guard.checkChange(beta, "workflow \"Close case\""));
        assertThrows(WorkspaceAccessDenied.class, () ->
                db.guard.checkDelete(OwnedKind.WORKFLOW, foreign, beta, "Close case"));
    }

    @Test
    @DisplayName("A builder sees an assigned Global workflow read-only, and cannot change Global objects")
    void nonAdminCannotChangeGlobal() {
        long shared = db.workflow("Send mail", null, "[]");
        db.ownership.assign(OwnedKind.WORKFLOW, String.valueOf(shared), alpha, "admin");

        assertDoesNotThrow(() -> db.guard.checkRead(OwnedKind.WORKFLOW, shared, null));
        assertThrows(WorkspaceAccessDenied.class, () ->
                db.guard.checkUpdate(OwnedKind.WORKFLOW, shared, null, "Send mail", List.of()));
        assertThrows(WorkspaceAccessDenied.class, () ->
                db.guard.ownerForNew(OwnedKind.WORKFLOW, "Other", null, true, List.of()));
        assertThrows(WorkspaceAccessDenied.class, () -> moves.moveToGlobal(OwnedKind.WORKFLOW, shared));
        assertThrows(WorkspaceAccessDenied.class, () ->
                moves.setAssignments(OwnedKind.WORKFLOW, String.valueOf(shared), List.of(alpha, beta)));
        assertEquals(Set.of(alpha), db.ownership.assignedTo(OwnedKind.WORKFLOW, String.valueOf(shared)));
    }

    @Test
    @DisplayName("An administrator cannot unassign a Global object a workspace still uses")
    void globalInUseCannotBeUnassigned() {
        OwnershipTestDb.signIn("admin", "ADMIN");
        long source = db.datasource("Shared database");
        long dataset = db.dataset("Orders", alpha, source);
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(source), alpha, "admin");

        WorkspaceRuleViolation refused = assertThrows(WorkspaceRuleViolation.class, () ->
                moves.setAssignments(OwnedKind.DATA_SOURCE, String.valueOf(source), List.of()));
        assertEquals("globalInUse", refused.code());
        assertTrue(refused.getMessage().contains("\"ALPHA\""), refused.getMessage());
        assertTrue(dataset > 0);
        assertEquals(Set.of(alpha), db.ownership.assignedTo(OwnedKind.DATA_SOURCE, String.valueOf(source)));
    }
}
