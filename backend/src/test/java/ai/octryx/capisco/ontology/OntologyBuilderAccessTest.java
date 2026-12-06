package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.detect.DetectionJobStore;
import ai.octryx.capisco.ontology.detect.DetectionJobs;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Builders and owners edit the ontology of their own workspace only; the Global ontology stays with administrators. */
class OntologyBuilderAccessTest {

    private OntologyTestDb test;
    private OntologyVersionService versions;
    private long alpha;
    private long betaId;

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        alpha = test.db.workspace("alpha");
        betaId = test.db.workspace("beta");
        test.db.builder(alpha, "bea");
        OwnershipTestDb.signIn("bea", "USER");
        versions = test.service();
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A builder drafts, edits and publishes the ontology of their workspace")
    void builderWorksOnOwnWorkspace() {
        OntologyScope own = test.scope("alpha");
        versions.saveDraft(own, OntologyFixtures.shop());
        assertEquals(1, versions.publish(test.scope("alpha")).getVersionNumber());
        assertEquals(List.of("alpha"), test.owners.editable().stream().map(OntologyScope::key).toList());
        assertDoesNotThrow(() -> test.owners.requireView(test.scope("alpha")));
    }

    @Test
    @DisplayName("A builder can neither read, draft, publish nor detect in another workspace, nor touch Global")
    void builderIsConfinedToOwnWorkspace() {
        OntologyScope beta = test.scope("beta");
        OntologyScope global = test.scope(OntologyScope.GLOBAL_KEY);
        assertThrows(WorkspaceAccessDenied.class, () -> test.owners.requireView(beta));
        assertThrows(WorkspaceAccessDenied.class, () -> versions.openDraft(beta));
        assertThrows(WorkspaceAccessDenied.class, () -> versions.editDraft(beta, OntologyFixtures.shop()));
        assertThrows(WorkspaceAccessDenied.class, () -> versions.publish(beta));
        assertThrows(WorkspaceAccessDenied.class, () -> versions.discardDraft(beta));
        assertThrows(WorkspaceAccessDenied.class, () -> versions.openDraft(global));
        DetectionJobs jobs = new DetectionJobs(null, null, versions, test.db.ownership, null, null, null,
                new DetectionJobStore(test.db.jdbc), new ai.octryx.capisco.instance.InstanceRole(), 60);
        assertThrows(WorkspaceAccessDenied.class, () -> jobs.start(beta, 1L));
        assertTrue(test.versions.rows.isEmpty());
        assertNull(test.scope("beta").ontologyId(), "nothing was created for the foreign workspace");
    }

    @Test
    @DisplayName("An owner of a workspace edits its ontology like a builder, and no other workspace's")
    void ownerWorksLikeBuilder() {
        test.db.owner(betaId, "olga");
        OwnershipTestDb.signIn("olga", "USER");
        versions.saveDraft(test.scope("beta"), OntologyFixtures.shop());
        assertEquals(1, versions.publish(test.scope("beta")).getVersionNumber());
        assertEquals(List.of("beta"), test.owners.editable().stream().map(OntologyScope::key).toList());
        assertThrows(WorkspaceAccessDenied.class, () -> versions.openDraft(test.scope("alpha")));
    }

    @Test
    @DisplayName("A signed-in user who is no member of a workspace edits no ontology, whatever their roles")
    void rolesAloneGrantNothing() {
        OwnershipTestDb.signIn("uma", "USER", "BUILDER");
        assertTrue(test.owners.editable().isEmpty());
        assertThrows(WorkspaceAccessDenied.class, () -> versions.openDraft(test.scope("alpha")));
    }

    @Test
    @DisplayName("An administrator edits every workspace's ontology and the Global one")
    void administratorEditsEverywhere() {
        OwnershipTestDb.signIn("root", "ADMIN");
        versions.saveDraft(test.scope("beta"), OntologyFixtures.shop());
        versions.saveDraft(test.scope(OntologyScope.GLOBAL_KEY), OntologyFixtures.shop());
        assertEquals(List.of(OntologyScope.GLOBAL_KEY, "alpha", "beta"),
                test.owners.editable().stream().map(OntologyScope::key).toList());
        assertEquals(2, test.versions.rows.size());
    }
}
