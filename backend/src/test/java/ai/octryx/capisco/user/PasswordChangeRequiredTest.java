package ai.octryx.capisco.user;

import ai.octryx.capisco.config.DataLoaderAccess;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.tenant.TenantRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The password-change flag: set for the bootstrap administrator and after an
 * administrator set or reset a password, cleared only by an acceptable change
 * of the own password. Repositories are lean proxies (no Mockito here).
 */
class PasswordChangeRequiredTest {

    private final Map<String, User> stored = new HashMap<>();
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private long nextId = 1;

    private UserRepository users() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "existsByUsername" -> stored.containsKey((String) args[0]);
                    case "existsByEmail" -> stored.values().stream().anyMatch(u -> args[0].equals(u.getEmail()));
                    case "findByUsername", "findWithGroupsByUsername" -> Optional.ofNullable(stored.get((String) args[0]));
                    case "findById" -> stored.values().stream().filter(u -> args[0].equals(u.getId())).findFirst();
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

    private <T> T unused(Class<T> type) {
        return type.cast(Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{type},
                (proxy, method, args) -> { throw new UnsupportedOperationException(method.getName()); }));
    }

    private User localUser(String username, String password, boolean flagged) {
        User u = new User(username, username + "@example.com", encoder.encode(password));
        u.setRoles(Set.of("USER"));
        u.setMustChangePassword(flagged);
        return users().save(u);
    }

    private OwnPasswordService service() {
        return new OwnPasswordService(users(), encoder, "admin");
    }

    @BeforeEach
    void clear() {
        stored.clear();
    }

    @Test
    @DisplayName("The bootstrap administrator is created with the flag set")
    void bootstrapAdminIsFlagged() {
        DataLoaderAccess.run(users(), encoder, "admin");
        User admin = stored.get("admin");
        assertTrue(admin.isMustChangePassword());
        assertTrue(encoder.matches("admin", admin.getPassword()));
    }

    @Test
    @DisplayName("Without APP_ADMIN_INITIAL_PASSWORD the administrator gets a random password, never admin/admin")
    void generatedInitialPassword() {
        DataLoaderAccess.run(users(), encoder, "");
        User admin = stored.get("admin");
        assertTrue(admin.isMustChangePassword());
        assertFalse(encoder.matches("admin", admin.getPassword()), "the first visitor must not be able to sign in as admin/admin");
        assertFalse(encoder.matches("", admin.getPassword()));
    }

    @Test
    @DisplayName("An existing administrator still on the initial password is flagged on start")
    void existingAdminOnInitialPasswordIsFlagged() {
        localUser("admin", "admin", false);
        DataLoaderAccess.run(users(), encoder, "admin");
        assertTrue(stored.get("admin").isMustChangePassword());
    }

    @Test
    @DisplayName("An existing administrator with an own password is left alone")
    void existingAdminWithOwnPasswordIsLeftAlone() {
        localUser("admin", "a-long-own-password", false);
        DataLoaderAccess.run(users(), encoder, "admin");
        assertFalse(stored.get("admin").isMustChangePassword());
    }

    @Test
    @DisplayName("A password set or reset by an administrator has to be changed at the next sign-in")
    void adminSetAndResetFlagTheUser() {
        UserService userService = new UserService(users(), encoder, unused(GroupRepository.class), unused(TenantRepository.class));
        CreateUserRequest create = new CreateUserRequest();
        create.setUsername("clerk");
        create.setEmail("clerk@example.com");
        create.setPassword("initial-pass");
        create.setActive(true);
        userService.createUser(create);
        assertTrue(stored.get("clerk").isMustChangePassword(), "created with an administrator's password");

        User other = localUser("other", "own-password-123", false);
        userService.resetPassword(other.getId(), "reset-by-admin");
        assertTrue(stored.get("other").isMustChangePassword(), "reset by an administrator");
    }

    @Test
    @DisplayName("Changing the own password clears the flag")
    void changeClearsTheFlag() {
        localUser("admin", "admin", true);
        service().change("admin", "admin", "a-much-better-secret");
        User admin = stored.get("admin");
        assertFalse(admin.isMustChangePassword());
        assertTrue(encoder.matches("a-much-better-secret", admin.getPassword()));
    }

    private OwnPasswordService.Refusal refusal(String current, String next) {
        return assertThrows(OwnPasswordService.RefusedException.class,
                () -> service().change("admin", current, next)).getRefusal();
    }

    @Test
    @DisplayName("Weak, unchanged, initial or wrongly confirmed passwords are refused and keep the flag")
    void weakOrOldPasswordsAreRefused() {
        localUser("admin", "the-current-password", true);
        assertEquals(OwnPasswordService.Refusal.CURRENT_PASSWORD_WRONG, refusal("wrong", "a-much-better-secret"));
        assertEquals(OwnPasswordService.Refusal.PASSWORD_TOO_SHORT, refusal("the-current-password", "short-11chr"));
        assertEquals(OwnPasswordService.Refusal.PASSWORD_UNCHANGED, refusal("the-current-password", "the-current-password"));
        assertEquals(OwnPasswordService.Refusal.PASSWORD_TOO_LONG, refusal("the-current-password", "x".repeat(73)));
        assertTrue(stored.get("admin").isMustChangePassword());
        assertTrue(encoder.matches("the-current-password", stored.get("admin").getPassword()));
    }

    @Test
    @DisplayName("The initial administrator password is refused even when it is long enough")
    void initialPasswordIsRefused() {
        localUser("admin", "current-password-1", true);
        OwnPasswordService longInitial = new OwnPasswordService(users(), encoder, "initial-from-env");
        assertEquals(OwnPasswordService.Refusal.PASSWORD_NOT_ALLOWED, assertThrows(OwnPasswordService.RefusedException.class,
                () -> longInitial.change("admin", "current-password-1", "initial-from-env")).getRefusal());
    }

    @Test
    @DisplayName("Accounts of an external provider have no local password to change")
    void externalAccountsAreRefused() {
        User proxied = localUser("proxied", "irrelevant", false);
        proxied.setLoginProvider("trusted-header");
        assertEquals(OwnPasswordService.Refusal.NOT_A_LOCAL_ACCOUNT, assertThrows(OwnPasswordService.RefusedException.class,
                () -> service().change("proxied", "irrelevant", "a-much-better-secret")).getRefusal());
    }
}
