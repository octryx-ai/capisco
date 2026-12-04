package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * {@code ${session.…}} comes from the login via the engine context, and request inputs cannot overwrite it.
 */
class SessionVariableTest {

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    @Test
    @DisplayName("The session variable comes from the context of the engine")
    void comesFromTheContext() {
        Map<String, Object> variables = new HashMap<>();
        variables.put("_context", Map.of("session", Map.of("tenant", "1042")));

        assertEquals("1042", WorkflowValueResolver.value(variables, "session.tenant"));
    }

    @Test
    @DisplayName("An input cannot overwrite the session variable")
    void inputDoesNotOverwrite() {
        Map<String, Object> variables = new HashMap<>();
        variables.put("_context", Map.of("session", Map.of("tenant", "1042")));
        // The request sends a field with exactly that name.
        variables.put("session", Map.of("tenant", "9999"));

        assertEquals("1042", WorkflowValueResolver.value(variables, "session.tenant"),
                "were it only a convention, the input would win here");
        assertEquals("1042", WorkflowValueResolver.resolve("${session.tenant}", variables));
        assertEquals("Tenant 1042", WorkflowValueResolver.interpolate("Tenant ${session.tenant}", variables));
    }

    @Test
    @DisplayName("Without a context the session variable stays empty")
    void emptyWithoutAContext() {
        Map<String, Object> variables = new HashMap<>();
        variables.put("session", Map.of("tenant", "9999"));

        assertNull(WorkflowValueResolver.value(variables, "session.tenant"));
    }

    @Test
    @DisplayName("The data id of the tenant is available - and no fixed second key")
    void theDataId() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", "1042"));

        Map<String, Object> values = service().sessionVariables();

        // Other tenant numbers are tenant properties, read through the tenant property node.
        assertEquals("1042", values.get("tenant"));
        assertEquals("Haus Nord", values.get("tenantName"));
        assertEquals("clerk", values.get("user"));
        assertEquals(Set.of("tenant", "tenantName", "user"), values.keySet());
    }

    @Test
    @DisplayName("Without a logged-in user the values stay empty - the batch has no tenant")
    void emptyWithoutAUser() {
        Map<String, Object> values = service().sessionVariables();

        assertNull(values.get("tenant"));
        assertNull(values.get("user"));
    }

    // ---------------------------------------------------------------- Helpers

    private TenantContextService service() {
        return new TenantContextService(userStore(), tenantStore());
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName())
                        && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn)
                        : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName())
                        ? List.of(tenant(70L, "Haus Nord", "1042"))
                        : standard(m.getReturnType()));
    }

    private static Tenant tenant(long id, String name, String dataId) {
        Tenant t = new Tenant(name, null);
        t.setId(id);
        t.setExternalKey(dataId);
        return t;
    }

    private void logIn(String name, Set<String> roles, Tenant tenant) {
        List<SimpleGrantedAuthority> permissions = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(name, "n/a", permissions));

        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant);
        this.signedIn = u;
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}
