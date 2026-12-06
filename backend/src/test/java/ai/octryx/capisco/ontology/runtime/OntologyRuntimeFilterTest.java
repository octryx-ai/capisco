package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyFixtures;
import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.model.RelationType;
import ai.octryx.capisco.workspace.AppWorkspaceService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** A type is visible only with a readable dataset, a relation only with both sides (and its link) readable. */
class OntologyRuntimeFilterTest {

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private static VisibleOntology visibleWith(Set<Long> readable) {
        return OntologyRuntime.filter("ops", OntologyFixtures.shop(),
                key -> Optional.ofNullable(OntologyFixtures.DATASETS.get(key)), readable::contains);
    }

    @Test
    void everythingReadableEverythingVisible() {
        VisibleOntology all = visibleWith(Set.of(1L, 2L, 3L, 4L, 5L, 6L));
        assertEquals(4, all.types().size());
        assertEquals(2, all.relations().size());
        assertEquals(1, all.timeEvents().size());
    }

    @Test
    void anUnreadableDatasetHidesItsTypeAndEveryRelationAndEventOfIt() {
        VisibleOntology noCustomers = visibleWith(Set.of(2L, 3L, 4L, 5L, 6L));
        assertEquals(List.of("order", "product", "tag"), noCustomers.types().stream().map(ObjectType::key).toList());
        assertEquals(List.of("product_tags"), noCustomers.relations().stream().map(RelationType::key).toList());
        assertFalse(noCustomers.datasets().containsKey("customers"));

        VisibleOntology noOrders = visibleWith(Set.of(1L, 3L, 4L, 5L, 6L));
        assertTrue(noOrders.timeEvents().isEmpty(), "events of an invisible type are invisible");
    }

    @Test
    void anUnreadableLinkDatasetHidesTheManyToManyRelationOnly() {
        VisibleOntology noLink = visibleWith(Set.of(1L, 2L, 3L, 5L, 6L));
        assertEquals(4, noLink.types().size());
        assertEquals(List.of("order_customer"), noLink.relations().stream().map(RelationType::key).toList());
    }

    @Test
    void anUnreadableEventDatasetHidesTheTimelineOnly() {
        VisibleOntology noEvents = visibleWith(Set.of(1L, 2L, 4L, 5L, 6L));
        assertEquals(4, noEvents.types().size());
        assertTrue(noEvents.timeEvents().isEmpty());
    }

    @Test
    void aWorkspaceIsOpenOnlyToItsUsersAndAdministrators() {
        AppWorkspaceService workspaces = new AppWorkspaceService(null, null, null) {
            @Override
            public List<Map<String, Object>> mine(Set<String> roles, String username) {
                return "pat".equals(username) ? List.of(Map.of("key", "sales")) : List.of();
            }
        };
        OntologyRuntime runtime = new OntologyRuntime(null, null, null, null, workspaces);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "pat", "n/a", List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        runtime.requireWorkspaceVisible("sales");
        assertThrows(AccessDeniedException.class, () -> runtime.requireWorkspaceVisible("ops"));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "root", "n/a", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        runtime.requireWorkspaceVisible("ops");
    }
}
