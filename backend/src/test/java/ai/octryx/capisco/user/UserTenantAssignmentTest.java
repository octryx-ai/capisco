package ai.octryx.capisco.user;

import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Assigning a tenant through the user administration must make the separation apply, checked through {@link TenantContextService}.
 * Pins the old bug where the marker was written instead of the assignment; repositories are lean proxies.
 */
class UserTenantAssignmentTest {

    /**
     * Two tenants, one below the other. The child is what makes the
     * difference visible: whoever is assigned the parent has to see both.
     */
    private static final long PARENT = 2L;
    private static final long CHILD = 3L;
    private static final long UNKNOWN = 404L;

    private final List<User> stored = new ArrayList<>();
    private final Map<Long, Tenant> tenants = Map.of(
            PARENT, tenant(PARENT, "Parent", null, "20"),
            CHILD, tenant(CHILD, "Child", PARENT, "30"));

    private UserService service;

    @BeforeEach
    void setUp() {
        stored.clear();
        stored.add(caseworker());
        service = new UserService(userRepo(), encoder(), groupRepo(), tenantRepo());
        signIn("admin", "ADMIN");
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    // ---------------------------------------------------------------- Tests

    @Test
    @DisplayName("A tenant assigned through the service is the subtree the tenant context sees")
    void anAssignmentReachesTheTenantContext() {
        UserDto saved = service.updateUser(1L, request(PARENT, null)).orElseThrow();

        assertEquals(PARENT, saved.getAssignedTenantId(), "the answer names the assignment");
        assertNull(saved.getTenantMarker(), "and does not turn it into the marker");

        signIn("clerk", "USER");
        Set<Tenant> visible = tenantContext().visibleTenants().orElseThrow(
                () -> new AssertionError("a user with an assignment must be restricted to their subtree"));
        assertEquals(Set.of(PARENT, CHILD),
                visible.stream().map(Tenant::getId).collect(java.util.stream.Collectors.toSet()),
                "the assigned tenant and everything below it - and nothing else");
    }

    @Test
    @DisplayName("Removing the assignment takes the subtree away again")
    void removingTheAssignmentApplies() {
        service.updateUser(1L, request(PARENT, null));
        UserDto saved = service.updateUser(1L, request(null, null)).orElseThrow();

        assertNull(saved.getAssignedTenantId());

        signIn("clerk", "USER");
        // Not "sees everything": a user without an assignment sees nothing
        // tenant-scoped at all, and says so.
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> tenantContext().visibleTenants());
        assertEquals(TenantContextService.DataAccess.NO_TENANT_ASSIGNED, tenantContext().dataAccess());
    }

    @Test
    @DisplayName("The marker alone assigns nothing - that was the whole finding")
    void theMarkerGrantsNothing() {
        UserDto saved = service.updateUser(1L, request(null, "2")).orElseThrow();

        assertEquals("2", saved.getTenantMarker());
        assertNull(saved.getAssignedTenantId(), "a marker is not an assignment");

        signIn("clerk", "USER");
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> tenantContext().visibleTenants(),
                "a marker must not let anybody see anything");
    }

    @Test
    @DisplayName("Both are kept side by side - the marker still reaches the token")
    void bothAreKeptSideBySide() {
        UserDto saved = service.updateUser(1L, request(CHILD, " ACME ")).orElseThrow();

        assertEquals(CHILD, saved.getAssignedTenantId());
        assertEquals("ACME", saved.getTenantMarker(), "trimmed, as before");
        assertEquals("ACME", stored.get(0).getTenantMarker(),
                "and stored on the user, where the token reads it");
    }

    @Test
    @DisplayName("A field the caller did not send is left alone")
    void whatIsNotSentIsNotRemoved() {
        service.updateUser(1L, request(PARENT, "ACME"));

        // A form that shows neither field - exactly how the assignment was
        // silently lost once before.
        UpdateUserRequest withoutTenantFields = new UpdateUserRequest();
        withoutTenantFields.setUsername("clerk");
        withoutTenantFields.setEmail("clerk@example.invalid");
        withoutTenantFields.setRoles(Set.of("USER"));
        UserDto saved = service.updateUser(1L, withoutTenantFields).orElseThrow();

        assertEquals(PARENT, saved.getAssignedTenantId());
        assertEquals("ACME", saved.getTenantMarker());
    }

    @Test
    @DisplayName("A tenant that does not exist is refused, not silently dropped")
    void anUnknownTenantIsRefused() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> service.updateUser(1L, request(UNKNOWN, null)));
        assertTrue(e.getMessage().contains(String.valueOf(UNKNOWN)), e.getMessage());
        assertNull(stored.get(0).getAssignedTenantId());
    }

    @Test
    @DisplayName("The old, ambiguous name \"tenantId\" is refused with a message that says which is meant")
    void theAmbiguousNameIsRefused() {
        UpdateUserRequest ambiguous = request(null, null);
        ambiguous.setTenantId("2");   // what a caller of the old contract sends

        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> service.updateUser(1L, ambiguous));
        assertTrue(e.getMessage().contains("assignedTenantId") && e.getMessage().contains("tenantMarker"),
                e.getMessage());
        // Nothing was written on the way to the refusal.
        assertNull(stored.get(0).getAssignedTenantId());
        assertNull(stored.get(0).getTenantMarker());

        CreateUserRequest create = new CreateUserRequest();
        create.setUsername("fresh");
        create.setEmail("fresh@example.invalid");
        create.setPassword("secret-enough");
        create.setTenantId("2");
        assertThrows(IllegalArgumentException.class, () -> service.createUser(create));
    }

    @Test
    @DisplayName("A new user gets the assignment as well, not only the marker")
    void creationAssignsToo() {
        CreateUserRequest create = new CreateUserRequest();
        create.setUsername("fresh");
        create.setEmail("fresh@example.invalid");
        create.setPassword("secret-enough");
        create.setRoles(Set.of("USER"));
        create.setAssignedTenantId(CHILD);
        create.setTenantMarker("ACME");

        UserDto created = service.createUser(create);

        assertEquals(CHILD, created.getAssignedTenantId());
        assertEquals("Child", created.getAssignedTenantName());
        assertEquals("ACME", created.getTenantMarker());
    }

    // --------------------------------------------------------------- Helpers

    private UpdateUserRequest request(Long assignedTenantId, String marker) {
        UpdateUserRequest request = new UpdateUserRequest();
        request.setUsername("clerk");
        request.setEmail("clerk@example.invalid");
        request.setRoles(Set.of("USER"));
        request.setAssignedTenantId(assignedTenantId);
        request.setTenantMarker(marker);
        return request;
    }

    private User caseworker() {
        User user = new User("clerk", "clerk@example.invalid", "hashed");
        user.setId(1L);
        user.setRoles(new HashSet<>(Set.of("USER")));
        user.setGroups(new HashSet<>());
        return user;
    }

    private static Tenant tenant(long id, String name, Long parent, String dataValue) {
        Tenant tenant = new Tenant(name, parent);
        tenant.setId(id);
        tenant.setExternalKey(dataValue);
        return tenant;
    }

    /** Puts a user into the SecurityContext - the tenant context reads it from there. */
    private void signIn(String username, String role) {
        Collection<SimpleGrantedAuthority> authorities = List.of(new SimpleGrantedAuthority("ROLE_" + role));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));
    }

    private TenantContextService tenantContext() {
        return new TenantContextService(userRepo(), tenantRepo());
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> stored.stream().filter(u -> args[0].equals(u.getId())).findFirst();
                    case "findByUsername", "findWithGroupsByUsername" ->
                            stored.stream().filter(u -> args[0].equals(u.getUsername())).findFirst();
                    case "existsByUsername" -> stored.stream().anyMatch(u -> args[0].equals(u.getUsername()));
                    case "existsByEmail" -> stored.stream().anyMatch(u -> args[0].equals(u.getEmail()));
                    case "countByRolesContaining" -> (long) stored.size();
                    case "save" -> {
                        User user = (User) args[0];
                        if (user.getId() == null) {
                            user.setId((long) (stored.size() + 1));
                            stored.add(user);
                        }
                        yield user;
                    }
                    case "findAll" -> List.copyOf(stored);
                    default -> fallback(method.getReturnType());
                });
    }

    private TenantRepository tenantRepo() {
        return (TenantRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> Optional.ofNullable(tenants.get((Long) args[0]));
                    case "findAll" -> new ArrayList<>(tenants.values());
                    default -> fallback(method.getReturnType());
                });
    }

    private GroupRepository groupRepo() {
        return (GroupRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{GroupRepository.class},
                (proxy, method, args) -> fallback(method.getReturnType()));
    }

    private PasswordEncoder encoder() {
        return new PasswordEncoder() {
            @Override
            public String encode(CharSequence rawPassword) {
                return "hashed:" + rawPassword;
            }

            @Override
            public boolean matches(CharSequence rawPassword, String encodedPassword) {
                return encode(rawPassword).equals(encodedPassword);
            }
        };
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
