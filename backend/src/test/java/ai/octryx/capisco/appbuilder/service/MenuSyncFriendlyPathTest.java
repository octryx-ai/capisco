package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * A menu entry that leads to a page by its readable address keeps the page's
 * VIEW roles, like one that leads there by {@code /appbuilder/<id>/view}.
 *
 * <p>Switching a menu to readable addresses otherwise silently ended the role
 * sync: the entry stayed visible to everybody while opening it failed.
 */
class MenuSyncFriendlyPathTest {

    @Test
    @DisplayName("The menu entry at /<application address>/<page address> gets the page's VIEW roles")
    void friendlyMenuEntryIsSynchronised() {
        Application app = new Application();
        app.setId(34L);
        app.setName("Order Desk (Copy)");
        app.setSlug("order-desk");
        AppBuilderPage page = new AppBuilderPage();
        page.setId(662L);
        page.setName("Orders · Analysis");
        page.setSlug("analytics");
        page.setApplicationId(34L);
        MenuItem entry = MenuItem.builder().id(595L).title("Analysis").path("/order-desk/analytics/").build();
        MenuItem other = MenuItem.builder().id(1L).title("Other").path("/order-desk-copy/analytics").build();

        List<MenuItem> saved = new ArrayList<>();
        AppBuilderMenuSyncService sync = new AppBuilderMenuSyncService(
                repo(MenuItemRepository.class, (name, args) -> switch (name) {
                    case "findAll" -> List.of(other, entry);
                    case "save" -> { saved.add((MenuItem) args[0]); yield args[0]; }
                    default -> null;
                }),
                repo(AppBuilderPagePermissionRepository.class, (name, args) -> "findByPageIdAndPermission".equals(name)
                        ? List.of(AppBuilderPagePermission.forRole(662L, "ANALYST", Permission.VIEW)) : null),
                repo(GroupRepository.class, (name, args) -> null),
                repo(AppBuilderPageRepository.class, (name, args) -> "findById".equals(name) && Long.valueOf(662L).equals(args[0])
                        ? Optional.of(page) : null),
                repo(ApplicationRepository.class, (name, args) -> "findById".equals(name) && Long.valueOf(34L).equals(args[0])
                        ? Optional.of(app) : null));

        sync.syncMenuRolesForPage(662L);

        assertEquals(List.of(entry), saved);
        assertEquals(Set.of("ANALYST", "ADMIN"), new HashSet<>(entry.getRoles()));
    }

    interface Answer {
        Object answer(String method, Object[] args);
    }

    @SuppressWarnings("unchecked")
    private static <T> T repo(Class<T> type, Answer answer) {
        return (T) Proxy.newProxyInstance(MenuSyncFriendlyPathTest.class.getClassLoader(), new Class<?>[]{type},
                (proxy, method, args) -> {
                    Object result = answer.answer(method.getName(), args);
                    if (result != null) return result;
                    Class<?> r = method.getReturnType();
                    if (r == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(r)) return List.of();
                    if (r == boolean.class) return false;
                    if (r == long.class) return 0L;
                    if (r == int.class) return 0;
                    return null;
                });
    }
}
