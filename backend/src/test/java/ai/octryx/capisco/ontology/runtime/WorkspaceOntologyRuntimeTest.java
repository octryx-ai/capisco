package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetAccessGuard;
import ai.octryx.capisco.ontology.OntologyFixtures;
import ai.octryx.capisco.ontology.OntologyTestDb;
import ai.octryx.capisco.ontology.OntologyVersionService;
import ai.octryx.capisco.workspace.AppWorkspaceService;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** The objects of a workspace come from its own ontology only, never from another workspace the user also sees. */
class WorkspaceOntologyRuntimeTest {

    private OntologyRuntime runtime;

    @BeforeEach
    void setUp() {
        OntologyTestDb test = new OntologyTestDb();
        test.db.workspace("alpha");
        test.db.workspace("beta");
        OntologyVersionService versions = test.service();
        OwnershipTestDb.signIn("root", "ADMIN");
        versions.saveDraft(test.scope("alpha"), OntologyFixtures.shop());
        versions.publish(test.scope("alpha"));
        AppWorkspaceService workspaces = new AppWorkspaceService(null, null, null) {
            @Override
            public List<Map<String, Object>> mine(Set<String> roles, String username) {
                return List.of(Map.of("key", "alpha"), Map.of("key", "beta"));
            }
        };
        runtime = new OntologyRuntime(versions, test.owners, test.datasets, new DatasetAccessGuard(null, null), workspaces);
        OwnershipTestDb.signIn("pat", "USER");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A workspace with a published ontology shows its types")
    void ownOntologyIsShown() {
        assertFalse(runtime.visible("alpha").types().isEmpty());
    }

    @Test
    @DisplayName("A workspace without an ontology shows no objects, even when another of the user's workspaces has one")
    void noFallbackToAnotherWorkspace() {
        assertTrue(runtime.visible("beta").types().isEmpty());
        assertTrue(runtime.visible(null).types().isEmpty());
        assertTrue(runtime.visible(" ").types().isEmpty());
    }
}
