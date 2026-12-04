package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.hibernate.LazyInitializationException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The groups of the logged-in user have to be readable without an open session, since {@code
 * spring.jpa.open-in-view} is off.
 */
class UserContextServiceTest {

    private static final String NAME = "erika";

    @BeforeEach
    void sendRequest() {
        // Without a request context the marker would not exist - and neither
        // would the case we want to check.
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(NAME, "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    // ------------------------------------------------------------------ Tests

    @Test
    @DisplayName("The groups are readable even when the summary is asked for first")
    void groupsWithoutAnOpenSession() {
        UserContextService service = new UserContextService(repository());

        // Exactly the order of the ACL endpoint: first the summary (it fills the
        // marker), then the groups.
        String summary = service.getCurrentUserAccessSummary();
        Set<Group> groups = service.getCurrentUserGroups();

        assertTrue(summary.contains("Groups: 1"),
                "the summary does not name the number of groups: " + summary);
        assertEquals(1, groups.size());
        assertEquals("Analysts", groups.iterator().next().getName());
    }

    @Test
    @DisplayName("The RLS clauses of the groups come with the user")
    void clausesWithoutAnOpenSession() {
        UserContextService service = new UserContextService(repository());

        assertEquals(List.of("tenant_id = 42"), service.getCurrentUserRlsClauses());
    }

    @Test
    @DisplayName("A user without groups yields empty clauses instead of an error")
    void withoutGroups() {
        User without = user(new LinkedHashSet<>());
        UserContextService service = new UserContextService(repository(without));

        assertEquals(List.of(), service.getCurrentUserRlsClauses());
        assertEquals(Set.of(), service.getCurrentUserGroups());
    }

    @Test
    @DisplayName("Without a login there are neither groups nor clauses")
    void withoutLogin() {
        SecurityContextHolder.clearContext();
        UserContextService service = new UserContextService(repository());

        assertEquals(Set.of(), service.getCurrentUserGroups());
        assertEquals(List.of(), service.getCurrentUserRlsClauses());
        assertEquals("No authenticated user", service.getCurrentUserAccessSummary());
    }

    // ------------------------------------------------------------- Stubs

    private UserRepository repository() {
        Group group = new Group();
        group.setId(7L);
        group.setName("Analysts");
        group.setRowLevelSecurity("tenant_id = 42");
        return repository(new LinkedHashSet<>(Set.of(group)));
    }

    private UserRepository repository(Set<Group> groups) {
        return repository(user(groups));
    }

    /**
     * The store distinguishes the two ways of reading just as the database does: the lean one
     * leaves the collection unread, the one with {@code EntityGraph} reads it along.
     */
    private UserRepository repository(User withGroups) {
        User lean = user(unreadCollection());
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByUsername" -> NAME.equals(args[0]) ? Optional.of(lean) : Optional.empty();
                    case "findWithGroupsByUsername" -> NAME.equals(args[0]) ? Optional.of(withGroups) : Optional.empty();
                    default -> standard(method.getReturnType());
                });
    }

    private User user(Set<Group> groups) {
        User u = new User();
        u.setUsername(NAME);
        u.setRoles(new LinkedHashSet<>(Set.of("USER")));
        u.setGroups(groups);
        return u;
    }

    /** Behaves like a detached Hibernate collection that was never read. */
    @SuppressWarnings("unchecked")
    private static Set<Group> unreadCollection() {
        return (Set<Group>) Proxy.newProxyInstance(
                UserContextServiceTest.class.getClassLoader(),
                new Class<?>[]{Set.class},
                (proxy, method, args) -> {
                    throw new LazyInitializationException(
                            "failed to lazily initialize a collection of role: "
                                    + User.class.getName() + ".groups: could not initialize proxy - no Session");
                });
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}
