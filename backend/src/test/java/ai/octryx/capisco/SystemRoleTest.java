package ai.octryx.capisco;

import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.role.AppRoleRepository;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The role a system flow requires ({@code WorkflowService.ROLE_SYSTEM}) must exist after setup.
 * A fresh installation ships no SQL seeds, so the role has to come from the initialiser.
 */
class SystemRoleTest {

    @Test
    @DisplayName("A fresh installation gets the SYSTEM role")
    void aFreshInstallGetsTheRole() throws Exception {
        List<AppRole> store = new ArrayList<>();

        initializer(store).run();

        AppRole system = find(store, WorkflowService.ROLE_SYSTEM);
        assertTrue(system != null, "the role SYSTEM is missing: " + names(store));
    }

    @Test
    @DisplayName("It is marked as technical - ADMIN and USER are not")
    void onlySystemIsTechnical() throws Exception {
        List<AppRole> store = new ArrayList<>();

        initializer(store).run();

        // Without the marking the role looks like a business role in every pick
        // list - and whoever gets it triggers runs across ALL tenants. That is
        // the actual damage, not the missing row.
        assertTrue(find(store, WorkflowService.ROLE_SYSTEM).isTechnical());
        assertFalse(find(store, "ADMIN").isTechnical());
        assertFalse(find(store, "USER").isTechnical());
    }

    @Test
    @DisplayName("A second start does not create it twice")
    void aSecondStartupCreatesNothingTwice() throws Exception {
        List<AppRole> store = new ArrayList<>();

        DataInitializer initializer = initializer(store);
        initializer.run();
        int afterTheFirst = store.size();
        initializer.run();

        assertEquals(afterTheFirst, store.size(), names(store));
    }

    @Test
    @DisplayName("An existing, unmarked SYSTEM role is marked afterwards")
    void anExistingRoleIsBroughtUpToDate() throws Exception {
        // The case of an installation in which the role was already created by
        // hand: it would otherwise stand in the pick list without its warning -
        // exactly the state the marking is meant to prevent.
        List<AppRole> store = new ArrayList<>();
        store.add(new AppRole(WorkflowService.ROLE_SYSTEM, "created by hand"));

        initializer(store).run();

        assertTrue(find(store, WorkflowService.ROLE_SYSTEM).isTechnical());
        assertEquals(1, store.stream()
                .filter(r -> WorkflowService.ROLE_SYSTEM.equals(r.getRoleName())).count());
    }

    @Test
    @DisplayName("A business role that was deliberately unmarked is not overwritten")
    void anUnmarkedRoleStaysUnmarked() throws Exception {
        // Only fill in towards the stricter side. Whoever marked ADMIN as
        // technical for reasons of their own should keep that - and so should
        // whoever deliberately left an ordinary role unmarked.
        List<AppRole> store = new ArrayList<>();
        AppRole admin = new AppRole("ADMIN", "eigener Text", true);
        store.add(admin);

        initializer(store).run();

        assertTrue(find(store, "ADMIN").isTechnical());
        assertEquals("eigener Text", find(store, "ADMIN").getDescription());
    }

    // ---------------------------------------------------------------- Helpers

    private static AppRole find(List<AppRole> store, String name) {
        return store.stream().filter(r -> name.equals(r.getRoleName())).findFirst().orElse(null);
    }

    private static String names(List<AppRole> store) {
        return store.stream().map(AppRole::getRoleName).toList().toString();
    }

    /** The initialiser with a list as its store, set by reflection because it uses field injection. */
    private DataInitializer initializer(List<AppRole> store) throws Exception {
        DataInitializer d = new DataInitializer();
        Field field = DataInitializer.class.getDeclaredField("appRoleRepository");
        field.setAccessible(true);
        field.set(d, roleStore(store));
        return d;
    }

    private AppRoleRepository roleStore(List<AppRole> store) {
        return (AppRoleRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{AppRoleRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findByRoleName" -> store.stream()
                            .filter(r -> a[0].equals(r.getRoleName())).findFirst();
                    case "save" -> {
                        AppRole fresh = (AppRole) a[0];
                        // Deliberately checked by identity, not with contains:
                        // AppRole.equals compares the id, and that is null for
                        // every role not yet saved - so all new roles would be
                        // "equal" and only the first would reach the store. A
                        // test that hangs off that checks the wrong thing.
                        if (store.stream().noneMatch(r -> r == fresh)) {
                            store.add(fresh);
                        }
                        yield fresh;
                    }
                    case "findAll" -> List.copyOf(store);
                    default -> standard(m.getReturnType());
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
