package ai.octryx.capisco.application;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A menu entry a module stops declaring (a module: "Interfaces &amp;
 * Variables" became "Templates") is hidden at the next start, not left behind
 * as a second entry - and not deleted either.
 */
class ModuleMenuRetirementTest {

    @Test
    void anUndeclaredEntryOfTheModuleIsHiddenAndKept() {
        List<Application> apps = new ArrayList<>();
        List<MenuItem> menu = new ArrayList<>();
        AtomicLong ids = new AtomicLong(100);
        MenuItem foreign = MenuItem.builder().id(1L).title("Elsewhere").path("/other/page").type("item")
                .visible(true).build();
        menu.add(foreign);

        new ModuleRegistry(List.of(module(List.of("/alpha/interfaces", "/alpha/lists"))),
                applications(apps, ids), menuItems(menu, ids)).registerModules();
        assertTrue(entry(menu, "/alpha/interfaces").getVisible());

        new ModuleRegistry(List.of(module(List.of("/alpha/templates", "/alpha/lists"))),
                applications(apps, ids), menuItems(menu, ids)).registerModules();
        assertFalse(entry(menu, "/alpha/interfaces").getVisible(), "retired entry hidden");
        assertTrue(entry(menu, "/alpha/templates").getVisible());
        assertTrue(entry(menu, "/alpha/lists").getVisible());
        assertTrue(foreign.getVisible(), "entries of other applications are not touched");
    }

    private static MenuItem entry(List<MenuItem> menu, String path) {
        return menu.stream().filter(m -> path.equals(m.getPath())).findFirst().orElseThrow();
    }

    private static CapiscoModuleDescriptor module(List<String> paths) {
        return new CapiscoModuleDescriptor() {
            @Override public String getId() { return "alpha"; }
            @Override public String getName() { return "alpha"; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return "alpha"; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/alpha"; }
            @Override public List<ModuleMenuItem> getMenuItems() {
                return paths.stream().map(p -> new ModuleMenuItem(p, p, "Box")).toList();
            }
            @Override public List<String> getDefaultRoles() { return List.of(); }
        };
    }

    private static ApplicationRepository applications(List<Application> apps, AtomicLong ids) {
        return (ApplicationRepository) Proxy.newProxyInstance(ModuleMenuRetirementTest.class.getClassLoader(),
                new Class<?>[]{ApplicationRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findAll", "findAllByOrderBySortOrderAscNameAsc",
                         "findByActiveTrueOrderBySortOrderAscNameAsc" -> List.copyOf(apps);
                    case "findById" -> apps.stream().filter(a -> a.getId().equals(args[0])).findFirst();
                    case "save" -> {
                        Application saved = (Application) args[0];
                        if (saved.getId() == null) saved.setId(ids.incrementAndGet());
                        if (apps.stream().noneMatch(a -> a == saved)) apps.add(saved);
                        yield saved;
                    }
                    default -> defaultFor(method.getReturnType());
                });
    }

    private static MenuItemRepository menuItems(List<MenuItem> menu, AtomicLong ids) {
        return (MenuItemRepository) Proxy.newProxyInstance(ModuleMenuRetirementTest.class.getClassLoader(),
                new Class<?>[]{MenuItemRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findAll" -> List.copyOf(menu);
                    case "findMaxPositionForTopLevel" -> 0;
                    case "save" -> {
                        MenuItem saved = (MenuItem) args[0];
                        if (saved.getId() == null) saved.setId(ids.incrementAndGet());
                        if (menu.stream().noneMatch(m -> m == saved)) menu.add(saved);
                        yield saved;
                    }
                    default -> defaultFor(method.getReturnType());
                });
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
