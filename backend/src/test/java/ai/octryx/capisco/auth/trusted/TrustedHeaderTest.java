package ai.octryx.capisco.auth.trusted;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

class TrustedHeaderTest {

    private final Map<String, User> stored = new HashMap<>();
    private int saves;

    private UserRepository repository() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findByUsername", "findWithGroupsByUsername" -> Optional.ofNullable(stored.get((String) args[0]));
                    case "save" -> {
                        saves++;
                        User u = (User) args[0];
                        stored.put(u.getUsername(), u);
                        yield u;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    private static TrustedHeaderSettings settings(boolean enabled) {
        return settings(enabled, false, "");
    }

    private static TrustedHeaderSettings settings(boolean enabled, boolean groupSync, String groupMap) {
        return new TrustedHeaderSettings(enabled, "X-Remote-User", "X-Remote-Groups",
                "ADMIN:ADMIN|USER,ANALYST:SalesAnalyst|Viewer,USER:USER", false, groupSync, groupMap);
    }

    /** App groups: TEAM_A_Viewer (by name), team B group with SSO role OPS_TEAM_B. */
    private static final List<Group> APP_GROUPS = List.of(
            group(1L, "TEAM_A_Viewer", null),
            group(2L, "TEAM_B_Viewer", "OPS_TEAM_B"),
            group(3L, "Unrelated", null));

    private static Group group(Long id, String name, String ssoRole) {
        Group g = new Group();
        g.setId(id);
        g.setName(name);
        g.setSsoRole(ssoRole);
        return g;
    }

    @SuppressWarnings("unchecked")
    private static GroupRepository groups() {
        return (GroupRepository) Proxy.newProxyInstance(TrustedHeaderTest.class.getClassLoader(),
                new Class<?>[]{GroupRepository.class}, (proxy, method, args) -> {
                    java.util.Collection<String> keys = ((java.util.Collection<String>) args[0]).stream()
                            .map(String::toUpperCase).toList();
                    return switch (method.getName()) {
                        case "findByNameInIgnoreCase" -> APP_GROUPS.stream()
                                .filter(g -> keys.contains(g.getName().toUpperCase())).toList();
                        case "findBySsoRoleInIgnoreCase" -> APP_GROUPS.stream()
                                .filter(g -> g.getSsoRole() != null && keys.contains(g.getSsoRole().toUpperCase())).toList();
                        default -> throw new UnsupportedOperationException(method.getName());
                    };
                });
    }

    private TrustedHeaderAuthenticationFilter filter() {
        TrustedHeaderSettings s = settings(true);
        return new TrustedHeaderAuthenticationFilter(s,
                new TrustedHeaderUserService(repository(), new BCryptPasswordEncoder(4), s, groups()));
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Groups map to roles, case-insensitively; unknown groups grant nothing")
    void roleMapping() {
        TrustedHeaderSettings s = settings(true);
        assertEquals(Set.of("ADMIN", "USER"), s.rolesFor("admin"));
        assertEquals(Set.of("SalesAnalyst", "Viewer", "ADMIN", "USER"), s.rolesFor("ANALYST, ADMIN"));
        assertTrue(s.rolesFor("SOMETHING-ELSE").isEmpty());
        assertTrue(s.rolesFor(null).isEmpty());
    }

    @Test
    @DisplayName("Switched on without a role map, the application refuses to start")
    void enabledNeedsRoleMap() {
        assertThrows(IllegalStateException.class,
                () -> new TrustedHeaderSettings(true, "X-Remote-User", "X-Remote-Groups", "", true, false, ""));
        assertThrows(IllegalStateException.class, () -> TrustedHeaderSettings.parseRoleMap("ADMIN"));
    }

    @Test
    @DisplayName("First request creates the user; the sign-in proxy's groups set the roles")
    void firstRequestCreatesUser() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/menu");
        request.addHeader("X-Remote-User", "maria");
        request.addHeader("X-Remote-Groups", "ANALYST");
        MockFilterChain chain = new MockFilterChain();

        filter().doFilter(request, new MockHttpServletResponse(), chain);

        assertNotNull(chain.getRequest(), "request must continue");
        var auth = SecurityContextHolder.getContext().getAuthentication();
        assertEquals("maria", auth.getName());
        assertEquals(Set.of("ROLE_SalesAnalyst", "ROLE_Viewer"), authorities(auth.getAuthorities()));
        User created = stored.get("maria");
        assertEquals("maria@proxy.invalid", created.getEmail());
        assertEquals(TrustedHeaderUserService.LOGIN_PROVIDER, created.getLoginProvider());
        assertEquals(Boolean.TRUE, request.getAttribute(TrustedHeaderAuthenticationFilter.AUTHENTICATED_BY_HEADER));
    }

    @Test
    @DisplayName("Roles follow the sign-in proxy on every request, and only a change is written")
    void rolesFollowTheProxy() throws Exception {
        TrustedHeaderAuthenticationFilter f = filter();
        call(f, "maria", "ADMIN");
        int savesAfterFirst = saves;
        call(f, "maria", "ADMIN");
        assertEquals(savesAfterFirst, saves, "unchanged roles must not be written");
        call(f, "maria", "ANALYST");
        assertEquals(Set.of("SalesAnalyst", "Viewer"), stored.get("maria").getRoles());
    }

    @Test
    @DisplayName("A sign-in proxy user whose groups grant no role is turned away with 403")
    void noRoleNoAccess() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/menu");
        request.addHeader("X-Remote-User", "guest");
        request.addHeader("X-Remote-Groups", "VISITOR");

        filter().doFilter(request, response, chain);

        assertEquals(403, response.getStatus());
        assertNull(chain.getRequest(), "must not continue to a token-based login");
        assertFalse(stored.containsKey("guest"), "no account for someone without a role");
    }

    @Test
    @DisplayName("The header decides over a token an earlier sign-in proxy user left in the browser")
    void headerBeatsOldToken() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "previous-user", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        call(filter(), "maria", "ANALYST");
        assertEquals("maria", SecurityContextHolder.getContext().getAuthentication().getName());
    }

    @Test
    @DisplayName("A user created by a parallel first request is read, not created twice")
    void concurrentFirstRequests() {
        TrustedHeaderSettings s = settings(true);
        User winner = new User();
        winner.setUsername("chef");
        winner.setRoles(new java.util.HashSet<>(Set.of("ADMIN", "USER")));
        winner.setActive(true);
        int[] finds = {0};
        UserRepository racing = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    // First look: not there yet. After the failed insert: the winner's row.
                    case "findByUsername" -> finds[0]++ == 0 ? Optional.empty() : Optional.of(winner);
                    case "save" -> throw new org.springframework.dao.DataIntegrityViolationException("duplicate username");
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        Optional<User> resolved = new TrustedHeaderUserService(racing, new BCryptPasswordEncoder(4), s, groups())
                .resolve("chef", "ADMIN");
        assertSame(winner, resolved.orElseThrow());
    }

    @Test
    @DisplayName("Group sync: proxy values match group names, SSO roles and GROUP_MAP; USER gives no group")
    void groupSync() {
        TrustedHeaderSettings s = settings(true, true, "PROXY_X:Unrelated");
        TrustedHeaderUserService users = new TrustedHeaderUserService(repository(), new BCryptPasswordEncoder(4), s, groups());

        User u = users.resolve("maria", "USER,TEAM_A_Viewer,ops_team_b").orElseThrow();
        assertEquals(Set.of("TEAM_A_Viewer", "TEAM_B_Viewer"),
                u.getGroups().stream().map(Group::getName).collect(Collectors.toSet()));
        assertEquals(Set.of("USER"), u.getRoles(), "a group value must not cost the role");

        u = users.resolve("maria", "USER,PROXY_X").orElseThrow();
        assertEquals(Set.of("Unrelated"), u.getGroups().stream().map(Group::getName).collect(Collectors.toSet()),
                "the sign-in proxy decides: groups no longer named are removed");
    }

    @Test
    @DisplayName("Group sync off: groups are never touched")
    void groupSyncOff() {
        TrustedHeaderSettings s = settings(true, false, "");
        User u = new TrustedHeaderUserService(repository(), new BCryptPasswordEncoder(4), s, groups())
                .resolve("maria", "USER,TEAM_A_Viewer").orElseThrow();
        assertTrue(u.getGroups() == null || u.getGroups().isEmpty());
    }

    @Test
    @DisplayName("Switched off, the headers are ignored entirely")
    void offMeansIgnored() throws Exception {
        TrustedHeaderSettings off = settings(false);
        TrustedHeaderAuthenticationFilter f = new TrustedHeaderAuthenticationFilter(off,
                new TrustedHeaderUserService(repository(), new BCryptPasswordEncoder(4), off, groups()));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/menu");
        request.addHeader("X-Remote-User", "maria");
        request.addHeader("X-Remote-Groups", "ADMIN");
        MockFilterChain chain = new MockFilterChain();

        f.doFilter(request, new MockHttpServletResponse(), chain);

        assertNotNull(chain.getRequest());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertTrue(stored.isEmpty());
    }

    private void call(TrustedHeaderAuthenticationFilter f, String user, String groups) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/menu");
        request.addHeader("X-Remote-User", user);
        request.addHeader("X-Remote-Groups", groups);
        f.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
    }

    private static Set<String> authorities(java.util.Collection<? extends GrantedAuthority> a) {
        return a.stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
    }

    @Test
    @DisplayName("A proxy demotion or group change ends the sessions issued before")
    void proxyRightsChangeEndsSessions() {
        var service = new TrustedHeaderUserService(repository(), new BCryptPasswordEncoder(4),
                settings(true, true, ""), groups());
        User user = service.resolve("maria", "ADMIN").orElseThrow();
        ReflectionTestUtils.setField(user, "id", 5L);
        String adminStamp = user.sessionStamp();
        user = service.resolve("maria", "USER").orElseThrow();
        assertEquals(Set.of("USER"), user.getRoles());
        assertNotEquals(adminStamp, user.sessionStamp(), "the stamp of the ADMIN session no longer matches");
        String userStamp = user.sessionStamp();
        user = service.resolve("maria", "USER,TEAM_A_Viewer").orElseThrow();
        assertNotEquals(userStamp, user.sessionStamp(), "joining a synced group changes the rights too");
    }
}
