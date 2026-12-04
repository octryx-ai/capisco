package ai.octryx.capisco.security;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.user.UpdateUserRequest;
import ai.octryx.capisco.user.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** Shared fixture of the session revocation tests: lean repositories, a real JWT provider and filter. */
abstract class SessionFixture {

    protected final Map<String, User> stored = new HashMap<>();
    protected final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    protected long nextId = 1;
    protected JwtTokenProvider provider;
    protected JwtAuthenticationFilter filter;
    protected RepositoryUserDetailsService details;
    protected final Map<Long, Group> groups = new HashMap<>();

    protected UserRepository users() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "existsByUsername" -> stored.containsKey((String) args[0]);
                    case "existsByEmail" -> stored.values().stream().anyMatch(u -> args[0].equals(u.getEmail()));
                    case "findByUsername", "findWithGroupsByUsername" -> Optional.ofNullable(stored.get((String) args[0]));
                    case "findById" -> stored.values().stream().filter(u -> args[0].equals(u.getId())).findFirst();
                    case "countByRolesContaining" -> stored.values().stream().filter(u -> u.getRoles().contains((String) args[0])).count();
                    case "delete" -> { stored.remove(((User) args[0]).getUsername()); yield null; }
                    case "deleteById" -> { stored.values().removeIf(u -> args[0].equals(u.getId())); yield null; }
                    case "save" -> {
                        User u = (User) args[0];
                        if (u.getId() == null) {
                            u.setId(nextId++);
                        }
                        stored.put(u.getUsername(), u);
                        yield u;
                    }
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "UserRepository proxy";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    protected <T> T unused(Class<T> type) {
        return type.cast(Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{type},
                (proxy, method, args) -> { throw new UnsupportedOperationException(method.getName()); }));
    }

    @BeforeEach
    void setUp() {
        provider = new JwtTokenProvider();
        byte[] secret = new byte[64];
        for (int i = 0; i < secret.length; i++) {
            secret[i] = (byte) (i + 3);
        }
        ReflectionTestUtils.setField(provider, "jwtSecretString", Base64.getEncoder().encodeToString(secret));
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", 60_000);
        ReflectionTestUtils.invokeMethod(provider, "init");
        details = new RepositoryUserDetailsService();
        ReflectionTestUtils.setField(details, "userRepository", users());
        filter = new JwtAuthenticationFilter(provider, details);
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    protected User user(String name, String password) {
        User u = new User(name, name + "@example.com", encoder.encode(password));
        u.setRoles(Set.of("USER"));
        return users().save(u);
    }

    protected static Authentication auth(String name) {
        var principal = new org.springframework.security.core.userdetails.User(
                name, "n/a", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

    protected String token(String name) {
        return provider.generateSessionToken(auth(name), stored.get(name), false);
    }

    /** The name the request is authenticated as after the JWT filter, or null. */
    protected String signedInAs(String token) throws Exception {
        SecurityContextHolder.clearContext();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/applications");
        request.addHeader("Authorization", "Bearer " + token);
        AtomicReference<String> seen = new AtomicReference<>();
        MockFilterChain chain = new MockFilterChain(new jakarta.servlet.http.HttpServlet() {
            @Override
            protected void service(jakarta.servlet.http.HttpServletRequest rq, jakarta.servlet.http.HttpServletResponse rs) {
                Authentication a = SecurityContextHolder.getContext().getAuthentication();
                seen.set(a == null ? null : a.getName());
            }
        }, filter);
        try {
            chain.doFilter(request, new MockHttpServletResponse());
        } finally {
            SecurityContextHolder.clearContext();
        }
        return seen.get();
    }

    protected UserService userService() {
        return new UserService(users(), encoder, groupRepository(), unused(TenantRepository.class));
    }

    protected GroupRepository groupRepository() {
        return (GroupRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{GroupRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> Optional.ofNullable(groups.get((Long) args[0]));
                    case "delete" -> { groups.remove(((Group) args[0]).getId()); yield null; }
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "GroupRepository proxy";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    protected Group group(long id, String name) {
        Group g = new Group(name, name);
        g.setId(id);
        groups.put(id, g);
        return g;
    }

    /** The administration form as it saves a user: same name and e-mail, the given roles and groups. */
    protected Optional<?> update(User user, Set<String> roles, Set<Long> groupIds) {
        UpdateUserRequest request = new UpdateUserRequest();
        request.setUsername(user.getUsername());
        request.setEmail(user.getEmail());
        request.setRoles(roles);
        if (groupIds != null) {
            var dtos = new HashSet<ai.octryx.capisco.group.GroupDto>();
            groupIds.forEach(id -> dtos.add(new ai.octryx.capisco.group.GroupDto(id)));
            request.setGroups(dtos);
        }
        return userService().updateUser(user.getId(), request);
    }

    protected void actAs(String admin) {
        SecurityContextHolder.getContext().setAuthentication(auth(admin));
    }
}
