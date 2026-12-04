package ai.octryx.capisco.auth.service;

import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.security.JwtTokenProvider;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * An identity-provider login links only by (provider, subject): never to an existing
 * account by name or e-mail, never to the built-in administrator, and it brings USER
 * unless a configured admin group matches.
 */
class OAuthUserLinkingTest {

    private final List<User> users = new ArrayList<>();
    private OAuthUserService service;
    private OAuthProvider provider;

    @BeforeEach
    void setUp() {
        UserRepository repo = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findByLoginProviderAndExternalId" -> users.stream()
                            .filter(u -> Objects.equals(u.getLoginProvider(), args[0]) && Objects.equals(u.getExternalId(), args[1]))
                            .findFirst();
                    case "findByUsername" -> users.stream().filter(u -> u.getUsername().equals(args[0])).findFirst();
                    case "existsByEmail" -> users.stream().anyMatch(u -> Objects.equals(u.getEmail(), args[0]));
                    case "save" -> {
                        User u = (User) args[0];
                        if (u.getId() == null) {
                            ReflectionTestUtils.setField(u, "id", (long) users.size() + 1001);
                            users.add(u);
                        }
                        yield u;
                    }
                    case "hashCode" -> 1;
                    case "equals" -> proxy == args[0];
                    case "toString" -> "users";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        GroupRepository groups = (GroupRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{GroupRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findBySsoRoleInIgnoreCase" -> List.of();
                    case "hashCode" -> 2;
                    case "equals" -> proxy == args[0];
                    default -> "groups";
                });
        service = new OAuthUserService(repo, new BCryptPasswordEncoder(4), groups);
        provider = new OAuthProvider();
        ReflectionTestUtils.setField(provider, "id", 7L);
        provider.setName("Example IdP");
        provider.setAllowedEmailDomains(new HashSet<>(Set.of("example.com")));

        User admin = new User("admin", "admin@example.com", "x");
        admin.setRoles(new HashSet<>(Set.of("ADMIN", "USER")));
        admin.setMustChangePassword(true);
        repoSave(admin);
        User alice = new User("alice", "alice@example.com", "x");
        alice.setRoles(new HashSet<>(Set.of("USER")));
        repoSave(alice);
    }

    private void repoSave(User u) {
        ReflectionTestUtils.setField(u, "id", (long) users.size() + 1001);
        users.add(u);
    }

    private static Map<String, Object> claims(String sub, String username, String email, List<String> groups) {
        Map<String, Object> c = new HashMap<>();
        c.put("sub", sub);
        if (username != null) c.put("preferred_username", username);
        if (email != null) {
            c.put("email", email);
            c.put("email_verified", true);
        }
        if (groups != null) c.put("groups", groups);
        return c;
    }

    @Test
    @DisplayName("An IdP user called 'admin' does not get the built-in administrator")
    void builtInAdminCannotBeTakenOver() {
        assertThrows(OAuthUserService.OAuthAccountConflictException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-1", "admin", "boss@example.com", List.of("admins")), provider));
        assertThrows(OAuthUserService.OAuthAccountConflictException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-1", null, "admin@example.com", null), provider));
        User admin = users.get(0);
        assertNull(admin.getLoginProvider());
        assertNull(admin.getExternalId());
    }

    @Test
    @DisplayName("An existing local account is never linked by name or e-mail")
    void noLinkByNameOrEmail() {
        assertThrows(OAuthUserService.OAuthAccountConflictException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-2", "alice", "alice.idp@example.com", null), provider));
        assertThrows(OAuthUserService.OAuthAccountConflictException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-2", "alice2", "alice@example.com", null), provider));
        assertEquals(2, users.size());
    }

    @Test
    @DisplayName("A new IdP account gets USER only and is found again by (provider, subject)")
    void newAccountUserOnly() {
        User created = service.findOrCreateOAuthUser(claims("idp-3", "bob", "bob@example.com", List.of("admins")), provider);
        assertEquals(Set.of("USER"), created.getRoles());
        assertEquals("oauth:7", created.getLoginProvider());
        assertEquals("idp-3", created.getExternalId());
        assertFalse(created.isMustChangePassword());

        User again = service.findOrCreateOAuthUser(claims("idp-3", "renamed", "bob@example.com", null), provider);
        assertSame(created, again);
        assertEquals("bob", again.getUsername());

        OAuthProvider other = new OAuthProvider();
        ReflectionTestUtils.setField(other, "id", 8L);
        other.setAllowedEmailDomains(Set.of("example.com"));
        // same subject at another provider is another person - and the name is taken
        assertThrows(OAuthUserService.OAuthAccountConflictException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-3", "bob", "bob2@example.com", null), other));
    }

    @Test
    @DisplayName("ADMIN only through a configured admin group, evaluated at every sign-in")
    void adminOnlyThroughConfiguredGroup() {
        service.setAdminGroups("platform-admins");
        User u = service.findOrCreateOAuthUser(claims("idp-4", "carol", "carol@example.com", List.of("Platform-Admins")), provider);
        assertEquals(Set.of("USER", "ADMIN"), u.getRoles());
        u = service.findOrCreateOAuthUser(claims("idp-4", "carol", "carol@example.com", List.of("readers")), provider);
        assertEquals(Set.of("USER"), u.getRoles());
    }

    @Test
    @DisplayName("Losing the admin group at the next sign-in ends the sessions issued as ADMIN")
    void adminGroupLossEndsSessions() {
        service.setAdminGroups("platform-admins");
        User u = service.findOrCreateOAuthUser(claims("idp-5", "dave", "dave@example.com", List.of("platform-admins")), provider);
        String adminStamp = u.sessionStamp();
        u = service.findOrCreateOAuthUser(claims("idp-5", "dave", "dave@example.com", List.of("readers")), provider);
        assertEquals(Set.of("USER"), u.getRoles());
        assertNotEquals(adminStamp, u.sessionStamp(), "a token stamped while ADMIN no longer matches");
    }

    @Test
    @DisplayName("A token of an SSO sign-in carries the session stamp; pwc only for a local account that must change it")
    void tokenClaims() {
        JwtTokenProvider tokens = new JwtTokenProvider();
        byte[] secret = new byte[64];
        for (int i = 0; i < secret.length; i++) secret[i] = (byte) (i + 3);
        ReflectionTestUtils.setField(tokens, "jwtSecretString", Base64.getEncoder().encodeToString(secret));
        ReflectionTestUtils.setField(tokens, "jwtExpirationMs", 60_000);
        ReflectionTestUtils.invokeMethod(tokens, "init");

        User sso = service.findOrCreateOAuthUser(claims("idp-5", "dave", "dave@example.com", null), provider);
        Claims c = parse(tokens.generateTokenForUser(sso), secret);
        assertEquals(sso.sessionStamp(), c.get(JwtTokenProvider.SESSION_CLAIM, String.class));
        assertNull(c.get(JwtTokenProvider.PASSWORD_CHANGE_CLAIM));

        User admin = users.get(0); // local, must change its password
        Claims local = parse(tokens.generateTokenForUser(admin), secret);
        assertEquals(Boolean.TRUE, local.get(JwtTokenProvider.PASSWORD_CHANGE_CLAIM, Boolean.class));
        assertEquals(admin.sessionStamp(), local.get(JwtTokenProvider.SESSION_CLAIM, String.class));
    }

    @Test
    @DisplayName("Without allowed domains nobody is provisioned, not even a valid subject of the provider")
    void noDomainsNoProvisioning() {
        provider.setAllowedEmailDomains(Set.of());
        assertThrows(OAuthUserService.OAuthAccessDeniedException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-6", "eve", "eve@example.com", null), provider));
        assertEquals(2, users.size());
    }

    @Test
    @DisplayName("An unverified address or a foreign domain gets no account")
    void verifiedAllowedDomainOnly() {
        Map<String, Object> unverified = claims("idp-7", "mallory", "mallory@example.com", null);
        unverified.put("email_verified", false);
        assertThrows(OAuthUserService.OAuthAccessDeniedException.class,
                () -> service.findOrCreateOAuthUser(unverified, provider));
        assertThrows(OAuthUserService.OAuthAccessDeniedException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-7", "mallory", "mallory@evil.example", null), provider));
        assertThrows(OAuthUserService.OAuthAccessDeniedException.class,
                () -> service.findOrCreateOAuthUser(claims("idp-7", "mallory", "mallory@sub.example.com", null), provider));
        assertEquals(2, users.size());
        User ok = service.findOrCreateOAuthUser(claims("idp-7", "frank", "Frank@EXAMPLE.com", null), provider);
        assertEquals("Frank@EXAMPLE.com", ok.getEmail());
    }

    private static Claims parse(String token, byte[] secret) {
        return Jwts.parser().setSigningKey(Keys.hmacShaKeyFor(secret)).build().parseClaimsJws(token).getBody();
    }
}
