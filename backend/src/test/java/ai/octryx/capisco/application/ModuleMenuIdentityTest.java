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
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A module's menu has the same identity in every installation, so a staging import updates rows instead of duplicating them.
 * Copies an earlier import left behind are healed at the next start.
 */
class ModuleMenuIdentityTest {

    private static final String MODULE = "beta";
    private static final List<ModuleMenuItem> ITEMS = List.of(
            new ModuleMenuItem("Things", "/beta/things", "Box", List.of()),
            new ModuleMenuItem("Other things", "/beta/other", "Box", List.of()));

    @Test
    @DisplayName("Two installations give the same module menu the same identities")
    void sameIdentityEverywhere() {
        Store source = new Store();
        Store target = new Store();
        registry(source).registerModules();
        registry(target).registerModules();
        assertEquals(uuids(source), uuids(target));
        assertEquals(3, uuids(source).size(), "one section and two entries");
    }

    @Test
    @DisplayName("Importing the source's menu rows into the target leaves the menu once")
    void importDoesNotDoubleTheMenu() {
        Store source = new Store();
        Store target = new Store();
        registry(source).registerModules();
        registry(target).registerModules();
        target.importByUuid(source);
        assertEquals(1, target.sections().size());
        assertEquals(2, target.items().size());
        registry(target).registerModules();
        assertEquals(1, target.sections().size(), "and a restart after the import changes nothing");
        assertEquals(2, target.items().size());
    }

    @Test
    @DisplayName("Copies an earlier import left behind are removed at the next start")
    void copiesFromAnEarlierImportAreHealed() {
        Store target = new Store();
        registry(target).registerModules();
        // What an import from an installation with random identities produced: a second section
        // with the same entries below it, all under other uuids.
        Long appId = target.apps.get(0).getId();
        MenuItem copy = target.add(MenuItem.builder().title(MODULE).type("section").position(10).visible(true)
                .applicationId(appId).uuid(UUID.randomUUID().toString()).build());
        for (ModuleMenuItem item : ITEMS) {
            target.add(MenuItem.builder().title(item.title()).path(item.path()).type("item").position(10).visible(true)
                    .parentId(copy.getId()).applicationId(appId).uuid(UUID.randomUUID().toString()).build());
        }
        assertEquals(2, target.sections().size());

        registry(target).registerModules();

        assertEquals(1, target.sections().size());
        assertEquals(2, target.items().size());
        Long section = target.sections().get(0).getId();
        assertTrue(target.items().stream().allMatch(i -> section.equals(i.getParentId())));
        Store fresh = new Store();
        registry(fresh).registerModules();
        assertEquals(uuids(fresh), uuids(target), "the kept rows carry the stable identity");
    }

    @Test
    @DisplayName("An entry the module no longer declares is removed; one an administrator added stays")
    void undeclaredEntriesOfTheModuleAreRemoved() {
        Store target = new Store();
        registry(target).registerModules();
        Long appId = target.apps.get(0).getId();
        Long section = target.sections().get(0).getId();
        // What an older version of the module registered, and an entry an administrator made by hand.
        target.add(MenuItem.builder().title("Gone").path("/beta/gone").type("item").position(30).visible(true)
                .parentId(section).applicationId(appId).uuid(ModuleRegistry.itemUuid(MODULE, "/beta/gone")).build());
        target.add(MenuItem.builder().title("Own").path("/beta/own").type("item").position(40).visible(true)
                .parentId(section).applicationId(appId).uuid(UUID.randomUUID().toString()).build());

        registry(target).registerModules();

        assertEquals(List.of("/beta/things", "/beta/other", "/beta/own"),
                target.items().stream().map(MenuItem::getPath).toList());
    }

    // ------------------------------------------------------------------ Setup

    private static Set<String> uuids(Store s) {
        return s.menu.stream().map(MenuItem::getUuid).collect(Collectors.toSet());
    }

    private static ModuleRegistry registry(Store store) {
        return new ModuleRegistry(List.of(descriptor()), store.applications(), store.menuItems());
    }

    private static CapiscoModuleDescriptor descriptor() {
        return new CapiscoModuleDescriptor() {
            @Override public String getId() { return MODULE; }
            @Override public String getName() { return MODULE; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return MODULE; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/" + MODULE; }
            @Override public List<ModuleMenuItem> getMenuItems() { return ITEMS; }
        };
    }

    /** A store that stores, assigning a random uuid on insert like {@code MenuItem#assignIdentifier}. */
    private static final class Store {
        final List<Application> apps = new ArrayList<>();
        final List<MenuItem> menu = new ArrayList<>();
        private final AtomicLong ids = new AtomicLong(100);

        List<MenuItem> sections() {
            return menu.stream().filter(m -> "section".equals(m.getType())).toList();
        }

        List<MenuItem> items() {
            return menu.stream().filter(m -> "item".equals(m.getType())).toList();
        }

        MenuItem add(MenuItem m) {
            if (m.getId() == null) m.setId(ids.incrementAndGet());
            if (m.getUuid() == null) m.assignIdentifier();
            if (menu.stream().noneMatch(x -> x == m)) menu.add(m);
            return m;
        }

        /** The staging import of menu rows: matched by uuid, a row not here is created (parent by uuid). */
        void importByUuid(Store source) {
            for (MenuItem s : source.menu) {
                MenuItem here = menu.stream().filter(m -> s.getUuid().equals(m.getUuid())).findFirst().orElse(null);
                Long parent = s.getParentId() == null ? null : source.menu.stream()
                        .filter(p -> p.getId().equals(s.getParentId())).findFirst()
                        .flatMap(p -> menu.stream().filter(m -> p.getUuid().equals(m.getUuid())).findFirst())
                        .map(MenuItem::getId).orElse(null);
                if (here == null) {
                    add(MenuItem.builder().uuid(s.getUuid()).title(s.getTitle()).path(s.getPath()).type(s.getType())
                            .position(s.getPosition()).visible(s.getVisible()).parentId(parent)
                            .applicationId(apps.get(0).getId()).build());
                } else {
                    here.setTitle(s.getTitle());
                    here.setParentId(parent);
                }
            }
        }

        ApplicationRepository applications() {
            return (ApplicationRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class<?>[]{ApplicationRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findAll" -> List.copyOf(apps);
                        case "save" -> {
                            Application saved = (Application) args[0];
                            if (saved.getId() == null) saved.setId(ids.incrementAndGet());
                            if (apps.stream().noneMatch(a -> a == saved)) apps.add(saved);
                            yield saved;
                        }
                        default -> defaultFor(method.getReturnType());
                    });
        }

        MenuItemRepository menuItems() {
            return (MenuItemRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                    new Class<?>[]{MenuItemRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findAll" -> List.copyOf(menu);
                        case "findMaxPositionForTopLevel" -> 0;
                        case "save" -> add((MenuItem) args[0]);
                        case "delete" -> {
                            menu.removeIf(m -> m == args[0]);
                            yield null;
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
