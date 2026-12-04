package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.querymonitor.service.TraceService;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Who is allowed to ask for a query plan. A plan is not a result, and that is exactly why it is
 * easy to wave through.
 */
class ExplainIsForAdministratorsTest {

    private User signedIn;

    @AfterEach
    void logOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A signed-in USER gets no query plan")
    void aPlainUserIsRefused() {
        signIn("clerk", "USER");

        AccessDeniedException refused = assertThrows(AccessDeniedException.class,
                () -> service().executeQuery(1L, request("EXPLAIN SELECT count(*) FROM operation")));

        assertTrue(refused.getMessage().contains("administrators"), refused.getMessage());
    }

    @Test
    @DisplayName("The same user may still read - the plan is what is withheld, not the data")
    void theSameUserMayStillRead() {
        signIn("clerk", "USER");

        // Reading gets past the permission check and only fails further along,
        // at the data source this test deliberately does not set up. What
        // matters here is WHICH refusal comes: not the one about EXPLAIN.
        RuntimeException later = assertThrows(RuntimeException.class,
                () -> service().executeQuery(1L, request("SELECT count(*) FROM operation")));

        assertTrue(later.getMessage().contains("No data sources configured"),
                "reading must not fail on the permission: " + later.getMessage());
    }

    @Test
    @DisplayName("An ADMIN gets past the permission check")
    void anAdministratorIsLetThrough() {
        signIn("admin", "USER", "ADMIN");

        // What follows is the missing data source, not the permission check.
        RuntimeException later = assertThrows(RuntimeException.class,
                () -> service().executeQuery(1L, request("EXPLAIN SELECT count(*) FROM operation")));

        assertTrue(later.getMessage().contains("No data sources configured"),
                "an ADMIN must not be refused: " + later.getMessage());
    }

    // ------------------------------------------------------------- Scaffolding

    private DatasetQueryService service() {
        // Only what the path touches before the decision is real: the dataset it is asked about,
        // the user context that answers "who is this", and the trace that every step reports into.
        return new DatasetQueryService(datasetStore(), null, null,
                new UserContextService(userStore()), null,
                new ai.octryx.capisco.tenant.TenantFilterService(
                        null, new SQLQueryModifier()),
                null, null, null, new TraceService());
    }

    private static QueryRequestDTO request(String sql) {
        QueryRequestDTO dto = new QueryRequestDTO();
        dto.setQuery(sql);
        dto.setLimit(10);
        return dto;
    }

    private void signIn(String username, String... roles) {
        List<SimpleGrantedAuthority> permissions = java.util.Arrays.stream(roles)
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", permissions));
        User u = new User();
        u.setUsername(username);
        u.setRoles(new HashSet<>(Set.of(roles)));
        u.setGroups(new HashSet<Group>());
        this.signedIn = u;
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> ("findWithGroupsByUsername".equals(m.getName())
                        || "findByUsername".equals(m.getName()))
                        && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn)
                        : standard(m.getReturnType()));
    }

    private DatasetRepository datasetStore() {
        Dataset dataset = new Dataset();
        dataset.setId(1L);
        dataset.setName("Operations");
        return (DatasetRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{DatasetRepository.class},
                (p, m, a) -> "findById".equals(m.getName())
                        ? Optional.of(dataset) : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}
