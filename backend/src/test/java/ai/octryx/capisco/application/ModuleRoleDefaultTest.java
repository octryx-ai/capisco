package ai.octryx.capisco.application;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A module ships its audience and the registration writes it once: it arrives, and it never overrules a later change.
 * Modules and roles are invented.
 */
class ModuleRoleDefaultTest {

    private static final String MODULE = "alpha";

    @Test
    @DisplayName("A module that ships an audience gets it written onto its new application")
    void defaultArrivesOnRegistration() {
        Store store = new Store();

        registry(store, descriptor(MODULE, List.of("SUPERVISOR"))).registerModules();

        Application app = store.byModule(MODULE);
        assertEquals(Set.of("SUPERVISOR"), app.getRoles());
        assertTrue(app.getModuleRolesApplied(), "and the row remembers that it happened");
    }

    @Test
    @DisplayName("An installation that already exists gets the audience at the next startup")
    void defaultReachesAnExistingInstallation() {
        // The upgrade case, and the reason the mark is not simply "the row is
        // new": the application was registered by an earlier version of the
        // module that shipped no audience, so its row exists and is open to
        // everyone. Restricting it must not depend on a hand-made database
        // entry in every installation that is already running.
        Store store = new Store();
        store.put(existing(MODULE, Set.of(), null));

        registry(store, descriptor(MODULE, List.of("SUPERVISOR"))).registerModules();

        assertEquals(Set.of("SUPERVISOR"), store.byModule(MODULE).getRoles());
    }

    @Test
    @DisplayName("What the installation decided afterwards survives the next startup")
    void installationKeepsTheLastWord() {
        // A customer may widen the audience and keep it; the module does not get the last word.
        Store store = new Store();
        store.put(existing(MODULE, Set.of("SUPERVISOR", "OPERATIONS"), true));

        registry(store, descriptor(MODULE, List.of("SUPERVISOR"))).registerModules();

        assertEquals(Set.of("SUPERVISOR", "OPERATIONS"), store.byModule(MODULE).getRoles());
    }

    @Test
    @DisplayName("Opening an application up again is a decision too, not an empty field")
    void widenedToEverybodyStaysWidened() {
        // "No roles" is a valid answer - everyone - and not "nobody has
        // configured this yet". A registration that filled in whatever it found
        // empty would close this application again at every restart, with
        // nothing anywhere to explain why.
        Store store = new Store();
        store.put(existing(MODULE, Set.of(), true));

        registry(store, descriptor(MODULE, List.of("SUPERVISOR"))).registerModules();

        assertEquals(Set.of(), store.byModule(MODULE).getRoles());
    }

    @Test
    @DisplayName("A module without an audience leaves the application open - and stays open to one")
    void moduleWithoutDefaultChangesNothing() {
        // No entry still means everyone; the mark stays unset so a later module version's default can still arrive.
        Store store = new Store();

        registry(store, descriptor(MODULE, List.of())).registerModules();

        Application app = store.byModule(MODULE);
        assertEquals(Set.of(), app.getRoles());
        assertFalse(Boolean.TRUE.equals(app.getModuleRolesApplied()));
    }

    @Test
    @DisplayName("An application built here is not touched by any module's audience")
    void handBuiltApplicationsAreLeftAlone() {
        Store store = new Store();
        Application own = existing(null, Set.of(), null);
        own.setName("Something built here");
        store.put(own);

        registry(store, descriptor(MODULE, List.of("SUPERVISOR"))).registerModules();

        assertEquals(Set.of("SUPERVISOR"), store.byModule(MODULE).getRoles(),
                "the module got its own application - so the registration did run");
        assertEquals(Set.of(), own.getRoles());
        assertFalse(Boolean.TRUE.equals(own.getModuleRolesApplied()));
    }

    // ------------------------------------------------------------------ Setup

    private static Application existing(String moduleId, Set<String> roles, Boolean applied) {
        Application a = new Application();
        a.setId(7L);
        a.setName(moduleId == null ? "Hand built" : moduleId);
        a.setModuleId(moduleId);
        a.setType(moduleId == null ? "BUILDER" : "MODULE");
        a.setActive(true);
        a.setRoles(new java.util.HashSet<>(roles));
        a.setModuleRolesApplied(applied);
        return a;
    }

    private ModuleRegistry registry(Store store, CapiscoModuleDescriptor descriptor) {
        return new ModuleRegistry(List.of(descriptor), store.applications(), store.menuItems());
    }

    private static CapiscoModuleDescriptor descriptor(String id, List<String> defaultRoles) {
        return new CapiscoModuleDescriptor() {
            @Override public String getId() { return id; }
            @Override public String getName() { return id; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return id; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/" + id; }
            @Override public List<ModuleMenuItem> getMenuItems() { return List.of(); }
            @Override public List<String> getDefaultRoles() { return defaultRoles; }
        };
    }

    /**
     * A store that actually stores - the registration reads back what it saved,
     * and a proxy that swallows saves would let every one of these tests pass
     * without the code doing anything.
     */
    private static final class Store {
        private final List<Application> apps = new ArrayList<>();
        private final List<MenuItem> menu = new ArrayList<>();
        private final AtomicLong ids = new AtomicLong(100);

        void put(Application app) {
            apps.add(app);
        }

        Application byModule(String moduleId) {
            return apps.stream()
                    .filter(a -> moduleId.equals(a.getModuleId()))
                    .findFirst()
                    .orElseThrow(() -> new AssertionError("no application for module " + moduleId));
        }

        ApplicationRepository applications() {
            return (ApplicationRepository) Proxy.newProxyInstance(
                    getClass().getClassLoader(),
                    new Class<?>[]{ApplicationRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findAll", "findAllByOrderBySortOrderAscNameAsc",
                             "findByActiveTrueOrderBySortOrderAscNameAsc" -> List.copyOf(apps);
                        case "findById" -> apps.stream()
                                .filter(a -> a.getId() != null && a.getId().equals(args[0])).findFirst();
                        case "save" -> {
                            Application saved = (Application) args[0];
                            if (saved.getId() == null) {
                                saved.setId(ids.incrementAndGet());
                            }
                            // By identity: two applications with equal fields are
                            // still two rows, and Lombok's equals would merge them.
                            if (apps.stream().noneMatch(a -> a == saved)) {
                                apps.add(saved);
                            }
                            yield saved;
                        }
                        default -> defaultFor(method.getReturnType());
                    });
        }

        MenuItemRepository menuItems() {
            return (MenuItemRepository) Proxy.newProxyInstance(
                    getClass().getClassLoader(),
                    new Class<?>[]{MenuItemRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findAll" -> List.copyOf(menu);
                        case "findMaxPositionForTopLevel" -> 0;
                        case "save" -> {
                            MenuItem saved = (MenuItem) args[0];
                            if (saved.getId() == null) {
                                saved.setId(ids.incrementAndGet());
                            }
                            if (menu.stream().noneMatch(m -> m == saved)) {
                                menu.add(saved);
                            }
                            yield saved;
                        }
                        default -> defaultFor(method.getReturnType());
                    });
        }
    }

    private static Object defaultFor(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
