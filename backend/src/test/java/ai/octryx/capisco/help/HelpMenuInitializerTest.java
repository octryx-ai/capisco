package ai.octryx.capisco.help;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class HelpMenuInitializerTest {

    /** A menu table in a list - just the four calls the initializer makes. */
    static MenuItemRepository menu(List<MenuItem> rows) {
        return (MenuItemRepository) java.lang.reflect.Proxy.newProxyInstance(MenuItemRepository.class.getClassLoader(),
                new Class[]{MenuItemRepository.class}, (proxy, m, args) -> switch (m.getName()) {
                    case "findByTypeOrderByPositionAsc" -> rows.stream().filter(r -> r.getType().equals(args[0])).toList();
                    case "findAll" -> new ArrayList<>(rows);
                    case "findMaxPositionByParentId" -> rows.stream().filter(r -> args[0].equals(r.getParentId()))
                            .mapToInt(MenuItem::getPosition).max().orElse(0);
                    case "save" -> { MenuItem item = (MenuItem) args[0]; item.setId(1000L + rows.size()); rows.add(item); yield item; }
                    default -> throw new UnsupportedOperationException(m.getName());
                });
    }

    static MenuItem row(long id, String title, String type, Long parent, String path, int position) {
        return MenuItem.builder().id(id).title(title).type(type).parentId(parent).path(path).position(position).applicationId(6L).build();
    }

    @Test
    void addsBothAdminEntriesUnderSystemOnceAndKeepsExistingOnes() {
        List<MenuItem> rows = new ArrayList<>(List.of(
                row(168, "System", "section", null, null, 20),
                row(182, "Applications", "item", 168L, "/applications-management", 70),
                // already there, maybe moved by an administrator: must stay as it is
                row(300, "My banners", "item", 999L, "/system/banners", 5)));
        var initializer = new HelpMenuInitializer(menu(rows));
        initializer.run(null);
        initializer.run(null);

        List<MenuItem> help = rows.stream().filter(r -> "/system/help".equals(r.getPath())).toList();
        assertEquals(1, help.size(), "idempotent");
        MenuItem item = help.get(0);
        assertEquals("Help pages", item.getTitle());
        assertEquals("BookOpen", item.getIcon());
        assertEquals("navigation.helpPages", item.getTranslationKey());
        assertEquals(168L, item.getParentId());
        assertEquals(6L, item.getApplicationId(), "same application as the System section");
        assertEquals(80, item.getPosition());
        assertEquals(Set.of("ADMIN"), item.getRoles());
        assertEquals("item", item.getType());
        assertEquals(1, rows.stream().filter(r -> "/system/banners".equals(r.getPath())).count());
        assertEquals("My banners", rows.stream().filter(r -> "/system/banners".equals(r.getPath())).findFirst().get().getTitle());
    }

    @Test
    void withoutSystemSectionNothingIsAdded() {
        List<MenuItem> rows = new ArrayList<>();
        new HelpMenuInitializer(menu(rows)).run(null);
        assertTrue(rows.isEmpty());
    }
}
