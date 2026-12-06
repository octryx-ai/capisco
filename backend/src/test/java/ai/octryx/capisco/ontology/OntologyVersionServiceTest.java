package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Drafts, publishing and versions of a workspace's ontology, and that plain users change none of it. */
class OntologyVersionServiceTest {

    private OntologyTestDb test;
    private OntologyVersionService versions;

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        test.db.workspace("ops");
        OwnershipTestDb.signIn("pat", "ADMIN");
        versions = test.service();
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private OntologyScope ops() {
        return test.scope("ops");
    }

    @Test
    void publishingArchivesThePreviousVersionAndAnOlderOneCanBeActivatedAgain() {
        versions.saveDraft(ops(), OntologyFixtures.shop());
        assertEquals(1, versions.publish(ops()).getVersionNumber());
        assertEquals(4, versions.published(ops()).objectTypes().size());

        OntologyModel smaller = new OntologyModel(OntologyFixtures.shop().objectTypes().subList(0, 1), List.of(), List.of());
        versions.saveDraft(ops(), smaller);
        assertEquals(2, versions.publish(ops()).getVersionNumber());
        assertEquals(1, versions.published(ops()).objectTypes().size());
        assertEquals(OntologyVersion.State.ARCHIVED, test.versions.rows.get(0).getState());

        versions.activate(ops(), 1);
        assertEquals(4, versions.published(ops()).objectTypes().size());
        assertEquals(OntologyVersion.State.ARCHIVED, test.versions.rows.get(1).getState());
    }

    @Test
    void theOntologyBelongsToItsWorkspace() {
        versions.saveDraft(ops(), OntologyFixtures.shop());
        Long owner = test.db.jdbc.queryForObject("SELECT workspace_id FROM ontologies WHERE id = ?", Long.class,
                ops().ontologyId());
        assertEquals(ops().workspaceId(), owner);
        assertTrue(test.scope(OntologyScope.GLOBAL_KEY).ontologyId() == null, "Global has no ontology yet");
    }

    @Test
    void aDraftWithProblemsIsNotPublished() {
        versions.saveDraft(ops(), new OntologyModel(List.of(OntologyFixtures.type("customer", "missing", "name")), List.of(), List.of()));
        OntologyValidationException refused = assertThrows(OntologyValidationException.class, () -> versions.publish(ops()));
        assertEquals(List.of("Object type 'customer': dataset 'missing' not found"), refused.problems());
        assertTrue(test.versions.state(OntologyVersion.State.PUBLISHED).isEmpty());
    }

    @Test
    void aNewDraftStartsFromThePublishedModel() {
        versions.saveDraft(ops(), OntologyFixtures.shop());
        versions.publish(ops());
        OntologyVersion draft = versions.openDraft(ops());
        assertEquals(2, draft.getVersionNumber());
        assertEquals(OntologyFixtures.shop(), OntologyJson.read(draft.getModel()));
    }

    @Test
    void aPlainUserCanNeitherEditNorPublishNorActivate() {
        OwnershipTestDb.signIn("ulla", "USER");
        assertThrows(AccessDeniedException.class, () -> versions.openDraft(ops()));
        assertThrows(AccessDeniedException.class, () -> versions.saveDraft(ops(), OntologyFixtures.shop()));
        assertThrows(AccessDeniedException.class, () -> versions.publish(ops()));
        assertThrows(AccessDeniedException.class, () -> versions.activate(ops(), 1));
        assertThrows(AccessDeniedException.class, () -> versions.discardDraft(ops()));
        assertThrows(AccessDeniedException.class, () -> test.owners.requireView(ops()));
        assertTrue(test.versions.rows.isEmpty());
    }

    @Test
    void theEditorEndpointsAreForBuildersAndAdministratorsAndTheRuntimeForSignedInUsers() {
        assertEquals(WorkspaceAccess.MAY_BUILD, OntologyAdminController.class.getAnnotation(PreAuthorize.class).value());
        assertEquals(WorkspaceAccess.MAY_BUILD, OntologyDetectionController.class.getAnnotation(PreAuthorize.class).value());
        assertEquals(WorkspaceAccess.MAY_BUILD, OntologyEditorController.class.getAnnotation(PreAuthorize.class).value());
        assertEquals("isAuthenticated()", ai.octryx.capisco.ontology.runtime.OntologyRuntimeController.class
                .getAnnotation(PreAuthorize.class).value());
    }
}
