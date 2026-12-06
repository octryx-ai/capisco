package ai.octryx.capisco.ontology;

import ai.octryx.capisco.workspace.ownership.OwnershipMoves;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The editor's assignment of the Global ontology: administrators choose the workspaces, whose runtime then uses it. */
class OntologyGlobalAssignmentsTest {

    private OntologyTestDb test;
    private OntologyGlobalAssignments assignments;
    private long alpha;
    private long beta;

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        alpha = test.db.workspace("alpha");
        beta = test.db.workspace("beta");
        OwnershipMoves moves = new OwnershipMoves(test.db.ownership, test.db.access, test.db.usages, test.db.references,
                test.db.audit);
        assignments = new OntologyGlobalAssignments(test.owners, moves, test.db.ownership, test.db.jdbc);
        OwnershipTestDb.signIn("root", "ADMIN");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> workspaces(Map<String, Object> view) {
        return (List<Map<String, Object>>) view.get("workspaces");
    }

    @Test
    @DisplayName("Assigning creates the Global ontology, and an assigned workspace without its own uses it")
    void assignedWorkspaceUsesGlobal() {
        assertNull(assignments.view().get("ontologyId"));
        test.owners.ensureOntology(test.scope("beta"));

        Map<String, Object> view = assignments.assign(List.of(alpha, beta));
        assertNotNull(view.get("ontologyId"));
        Map<String, Object> first = workspaces(view).get(0);
        assertEquals("alpha", first.get("key"));
        assertEquals(true, first.get("assigned"));
        assertEquals(false, first.get("ownOntology"));
        assertEquals(true, workspaces(view).get(1).get("ownOntology"));

        assertTrue(test.owners.runtimeScope(test.scope("alpha")).orElseThrow().global());
        assertFalse(test.owners.runtimeScope(test.scope("beta")).orElseThrow().global(), "its own ontology wins");

        assignments.assign(List.of(beta));
        assertFalse(test.owners.runtimeScope(test.scope("alpha")).orElseThrow().global());
    }

    @Test
    @DisplayName("A builder can neither read nor change the assignment")
    void builderIsRefused() {
        test.db.builder(alpha, "bea");
        OwnershipTestDb.signIn("bea", "USER");
        assertThrows(WorkspaceAccessDenied.class, () -> assignments.view());
        assertThrows(WorkspaceAccessDenied.class, () -> assignments.assign(List.of(alpha)));
        assertNull(test.scope(OntologyScope.GLOBAL_KEY).ontologyId(), "nothing was created");
    }
}
