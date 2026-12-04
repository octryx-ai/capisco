package ai.octryx.capisco.staging;

import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.staging.service.StagingImportService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A mirror leaves a module's own menu to the module's registration. The case. */
class StagingModuleMenuMirrorTest {

    private static final String MODULE = "inventory";
    private static final String SECTION = ModuleRegistry.sectionUuid(MODULE);
    private static final String SERVERS = ModuleRegistry.itemUuid(MODULE, "/inventory/servers");

    /** Applications here: id, name, module id. */
    private final List<Object[]> applications = List.of(
            new Object[]{1L, "Platform", null},
            new Object[]{7L, "Inventory", MODULE});

    /** Menu rows here: id, uuid, type, path, title, application id. */
    private final List<Object[]> menu = List.of(
            new Object[]{37L, SECTION, "section", null, "Inventory", 7L},
            new Object[]{38L, SERVERS, "item", "/inventory/servers", "Servers", 7L},
            // Added by hand under the module's application: not the registration's, mirrored as before.
            new Object[]{39L, "by-hand", "item", "/inventory/notes", "Notes", 7L},
            new Object[]{60L, "platform-gone", "item", "/only-here", "Only here", 1L},
            new Object[]{61L, "platform-kept", "item", "/kept", "Kept", 1L});

    /** A source without the module: its platform entry and its platform application only. */
    private static Map<String, String> repository() {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"menu\",\"applications\"],\"counts\":{\"menu\":1,\"applications\":1}}");
        files.put("menu/platform-kept.json", "{\"uuid\":\"platform-kept\",\"title\":\"Kept\",\"type\":\"item\","
                + "\"path\":\"/kept\",\"position\":10,\"visible\":true,\"external\":false,\"applicationName\":\"Platform\"}");
        files.put("applications/Platform.json", "{\"name\":\"Platform\",\"type\":\"BUILDER\",\"active\":true}");
        return files;
    }

    @Test
    @DisplayName("The mirror preview does not offer a module's menu or application for removal")
    void previewKeepsTheModuleMenu() throws Exception {
        var differences = importer(new ArrayList<>()).compare(repository(), true);
        List<String> obsolete = differences.stream().filter(d -> "obsolete".equals(d.verdict()))
                .map(d -> d.kind() + ":" + d.name()).sorted().toList();
        assertEquals(List.of("menu:Notes", "menu:Only here"), obsolete, differences.toString());
    }

    @Test
    @DisplayName("The mirror does not delete a module's menu or application; platform entries go as before")
    void cleanUpKeepsTheModuleMenu() throws Exception {
        List<String> executed = new ArrayList<>();
        importer(executed).cleanUp(repository());
        List<String> deleted = executed.stream().filter(s -> s.startsWith("DELETE FROM menu_items WHERE id")
                || s.startsWith("DELETE FROM applications WHERE id")).sorted().toList();
        assertEquals(List.of("DELETE FROM menu_items WHERE id = :id #39", "DELETE FROM menu_items WHERE id = :id #60"),
                deleted, executed.toString());
        assertTrue(executed.stream().noneMatch(s -> s.endsWith("#37") || s.endsWith("#38") || s.endsWith("#7")),
                executed.toString());
    }

    // --------------------------------------------------------------- Tooling

    private StagingImportService importer(List<String> executed) throws Exception {
        StagingImportService s = new StagingImportService(transactions());
        Field field = StagingImportService.class.getDeclaredField("entityManager");
        field.setAccessible(true);
        field.set(s, database(executed));
        return s;
    }

    private EntityManager database(List<String> executed) {
        return (EntityManager) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{EntityManager.class},
                (p, m, a) -> "createNativeQuery".equals(m.getName()) ? query(String.valueOf(a[0]), executed)
                        : standard(m.getReturnType()));
    }

    private Object applicationName(Object id) {
        return applications.stream().filter(r -> r[0].equals(id)).map(r -> r[1]).findFirst().orElse(null);
    }

    private Object moduleOf(Object applicationId) {
        return applications.stream().filter(r -> r[0].equals(applicationId) && r[2] != null).map(r -> r[2])
                .findFirst().orElse(null);
    }

    /** The queries the comparison and the clean-up issue against menu and applications. */
    private List<?> answer(String sql, Map<String, Object> params) {
        if (sql.startsWith("SELECT m.id, m.uuid, m.type, m.path, m.title, a.name, p.title FROM menu_items m")) {
            List<Object[]> rows = new ArrayList<>();
            menu.forEach(r -> rows.add(new Object[]{r[0], r[1], r[2], r[3], r[4], applicationName(r[5]), null}));
            return rows;
        }
        if (sql.startsWith("SELECT m.id, m.uuid, m.type, m.path, a.module_id FROM menu_items m")) {
            List<Object[]> rows = new ArrayList<>();
            menu.stream().filter(r -> moduleOf(r[5]) != null)
                    .forEach(r -> rows.add(new Object[]{r[0], r[1], r[2], r[3], moduleOf(r[5])}));
            return rows;
        }
        if (sql.startsWith("SELECT id FROM applications WHERE module_id IS NOT NULL")) {
            return applications.stream().filter(r -> r[2] != null).map(r -> r[0]).toList();
        }
        if (sql.startsWith("SELECT uuid, title, id FROM menu_items")) {
            List<Object[]> rows = new ArrayList<>();
            menu.forEach(r -> rows.add(new Object[]{r[1], r[4], r[0]}));
            return rows;
        }
        if (sql.startsWith("SELECT name, name, id FROM applications")) {
            List<Object[]> rows = new ArrayList<>();
            applications.forEach(r -> rows.add(new Object[]{r[1], r[1], r[0]}));
            return rows;
        }
        if (sql.startsWith("SELECT id FROM menu_items WHERE uuid = :w")) {
            return menu.stream().filter(r -> r[1].equals(params.get("w"))).map(r -> r[0]).toList();
        }
        if (sql.startsWith("SELECT id FROM applications WHERE name = :w")) {
            return applications.stream().filter(r -> r[1].equals(params.get("w"))).map(r -> r[0]).toList();
        }
        return List.of();
    }

    private Query query(String sql, List<String> executed) {
        Map<String, Object> params = new HashMap<>();
        return (Query) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{Query.class},
                (p, m, a) -> switch (m.getName()) {
                    case "setParameter" -> {
                        if (a[0] instanceof String name) params.put(name, a[1]);
                        yield p;
                    }
                    case "getResultList" -> answer(sql, params);
                    case "getSingleResult" -> {
                        List<?> hits = answer(sql, params);
                        yield hits.isEmpty() ? null : hits.get(0);
                    }
                    case "executeUpdate" -> {
                        executed.add(sql + " #" + params.get("id"));
                        yield 1;
                    }
                    default -> standard(m.getReturnType());
                });
    }

    private PlatformTransactionManager transactions() {
        TransactionStatus status = (TransactionStatus) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{TransactionStatus.class}, (p, m, a) -> standard(m.getReturnType()));
        return (PlatformTransactionManager) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{PlatformTransactionManager.class}, (p, m, a) -> "getTransaction".equals(m.getName()) ? status : null);
    }

    private static Object standard(Class<?> type) {
        if (!type.isPrimitive()) return null;
        if (type == boolean.class) return false;
        if (type == void.class) return null;
        if (type == long.class) return 0L;
        if (type == double.class) return 0d;
        if (type == float.class) return 0f;
        return 0;
    }
}
