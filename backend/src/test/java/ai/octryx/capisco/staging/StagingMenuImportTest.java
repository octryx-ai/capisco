package ai.octryx.capisco.staging;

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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Menu entries on import: a module's own section and page routes. Section. */
class StagingMenuImportTest {

    private static final String SECTION = "00000000-0000-4000-8000-000000000007";
    private static final String ITEM = "7c1d2e3f-0000-4000-8000-000000000001";
    private static final String PAGE = "00000000-0000-4000-8000-000000000001";
    private static final String MISSING_PAGE = "00000000-0000-4000-8000-000000000005";
    private static final long APPLICATION_ID = 7L;

    /** Rows here: id, uuid, type, path, title, position. */
    private final List<Object[]> menu = new ArrayList<>(List.of(
            new Object[]{37L, SECTION, "section", null, "Demo Module", 50},
            new Object[]{38L, ITEM, "item", "/appbuilder/9042/view", "Reports", 10}));
    private final Map<Long, List<String>> roles = new HashMap<>(Map.of(37L, List.of("ADMIN"), 38L, List.of("ADMIN")));

    /** The file of the report, as exported. */
    private static final String SECTION_FILE = "{\"applicationName\":\"Demo Module\",\"external\":false,\"icon\":null,"
            + "\"parentUuid\":null,\"path\":null,\"position\":60,\"stages\":null,\"title\":\"Demo Module\","
            + "\"translation_key\":\"menu.module.demo-module\",\"type\":\"section\",\"uuid\":\"" + SECTION + "\",\"visible\":true}";

    private record Executed(String sql, Map<String, Object> params) { }

    @Test
    @DisplayName("A module's section without roles imports: the position applies and the roles here stay")
    void sectionWithoutRolesImportsAndKeepsRoles() throws Exception {
        List<Executed> executed = new ArrayList<>();
        Map<String, Object> result = importer(executed).applyBundle(files(SECTION_FILE), "importer", false, true);

        assertEquals(0, result.get("skipped"), String.valueOf(result.get("notes")));
        assertEquals(1, result.get("updated"), String.valueOf(result.get("notes")));
        Executed update = executed.stream().filter(e -> e.sql().startsWith("UPDATE menu_items SET")).findFirst()
                .orElseThrow(() -> new AssertionError(executed.toString()));
        assertEquals(60L, update.params().get("position"));
        assertFalse(executed.stream().anyMatch(e -> e.sql().contains("menu_item_roles")),
                "no roles in the file: the roles here are not touched - " + executed);
        assertFalse(String.valueOf(result.get("notes")).contains("NullPointerException"), String.valueOf(result.get("notes")));
    }

    @Test
    @DisplayName("The preview does not read a missing roles key as 'remove all roles'")
    void previewWithoutRolesShowsOnlyThePosition() throws Exception {
        var differences = importer(new ArrayList<>()).compare(files(SECTION_FILE), false);
        var section = differences.stream().filter(d -> SECTION.equals(d.identifier())).findFirst().orElseThrow();
        assertEquals("changed", section.verdict());
        assertEquals(List.of("position: 50 -> 60"), section.fields());
    }

    @Test
    @DisplayName("An explicit empty roles list still clears the roles - 'none' can travel")
    void explicitEmptyRolesStillApply() throws Exception {
        List<Executed> executed = new ArrayList<>();
        String file = SECTION_FILE.replace("\"position\":60", "\"position\":50").replace("\"visible\":true", "\"visible\":true,\"roles\":[]");
        importer(executed).applyBundle(files(file), "importer", false, true);
        assertTrue(executed.stream().anyMatch(e -> e.sql().startsWith("DELETE FROM menu_item_roles")), executed.toString());
    }

    @Test
    @DisplayName("A page route by uuid is stored with this environment's page id")
    void routeByUuidBecomesLocalId() throws Exception {
        List<Executed> executed = new ArrayList<>();
        String item = itemFile("/appbuilder/" + PAGE + "/view?tenant_id=7", 20);
        Map<String, Object> result = importer(executed).applyBundle(files(item), "importer", false, true);
        Executed update = executed.stream().filter(e -> e.sql().startsWith("UPDATE menu_items SET")).findFirst()
                .orElseThrow(() -> new AssertionError(executed + " " + result));
        assertEquals("/appbuilder/9042/view?tenant_id=7", update.params().get("path"));
        assertEquals(20L, update.params().get("position"));

        // The same route with only the uuid as difference is no change at all.
        List<Executed> again = new ArrayList<>();
        Map<String, Object> second = importer(again).applyBundle(files(itemFile("/appbuilder/" + PAGE + "/view", 10)),
                "importer", false, true);
        assertEquals(1, second.get("unchanged"), String.valueOf(second.get("notes")));
    }

    @Test
    @DisplayName("A route to a page this environment does not have stays as it came, with a note")
    void unknownPageIsKeptAndNoted() throws Exception {
        List<Executed> executed = new ArrayList<>();
        Map<String, Object> result = importer(executed).applyBundle(
                files(itemFile("/appbuilder/" + MISSING_PAGE + "/view", 10)), "importer", false, true);
        Executed update = executed.stream().filter(e -> e.sql().startsWith("UPDATE menu_items SET")).findFirst()
                .orElseThrow(() -> new AssertionError(executed.toString()));
        assertEquals("/appbuilder/" + MISSING_PAGE + "/view", update.params().get("path"));
        assertTrue(String.valueOf(result.get("notes")).contains("routes to a page not found here [" + MISSING_PAGE + "]"),
                String.valueOf(result.get("notes")));
    }

    @Test
    @DisplayName("An older export with the numeric route is imported as before")
    void numericRouteFromOlderExportIsUnchanged() throws Exception {
        Map<String, Object> result = importer(new ArrayList<>()).applyBundle(
                files(itemFile("/appbuilder/9042/view", 10)), "importer", false, true);
        assertEquals(1, result.get("unchanged"), String.valueOf(result.get("notes")));
    }

    // --------------------------------------------------------------- Tooling

    private static String itemFile(String path, int position) {
        return "{\"applicationName\":\"Demo Module\",\"external\":false,\"icon\":null,\"parentUuid\":\"" + SECTION
                + "\",\"path\":\"" + path + "\",\"position\":" + position + ",\"stages\":null,\"title\":\"Reports\","
                + "\"type\":\"item\",\"uuid\":\"" + ITEM + "\",\"visible\":true,\"roles\":[\"ADMIN\"]}";
    }

    private static Map<String, String> files(String... menuFiles) {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"menu\"]}");
        for (String f : menuFiles) {
            String uuid = f.replaceAll(".*\"uuid\":\"([^\"]+)\".*", "$1");
            files.put("menu/" + uuid + ".json", f);
        }
        return files;
    }

    private Object[] row(Object id) {
        return menu.stream().filter(r -> r[0].equals(id)).findFirst().orElse(null);
    }

    private Object column(Object[] r, String column) {
        return switch (column) {
            case "uuid" -> r[1];
            case "type" -> r[2];
            case "path" -> r[3];
            case "title" -> r[4];
            case "position" -> r[5];
            case "visible" -> true;
            case "external" -> false;
            case "translation_key" -> SECTION.equals(r[1]) ? "menu.module.demo-module" : null;
            case "parent_id" -> SECTION.equals(r[1]) ? null : 37L;
            case "application_id" -> APPLICATION_ID;
            default -> null;
        };
    }

    private List<?> answer(String sql, Map<String, Object> params) {
        if (sql.startsWith("SELECT m.id, m.uuid, m.type, m.path, m.title, a.name, p.title FROM menu_items m")) {
            List<Object[]> rows = new ArrayList<>();
            for (Object[] r : menu) rows.add(new Object[]{r[0], r[1], r[2], r[3], r[4], "Demo Module", null});
            return rows;
        }
        if (sql.startsWith("SELECT id FROM menu_items WHERE uuid = :w")) {
            return menu.stream().filter(r -> r[1].equals(params.get("w"))).map(r -> r[0]).toList();
        }
        var field = java.util.regex.Pattern.compile("SELECT (\\w+) FROM menu_items WHERE id = :id").matcher(sql);
        if (field.matches()) {
            Object[] r = row(params.get("id"));
            List<Object> hit = new ArrayList<>();
            if (r != null) hit.add(column(r, field.group(1)));
            return hit;
        }
        if (sql.startsWith("SELECT id FROM applications WHERE name = :w")) {
            return "Demo Module".equals(params.get("w")) ? List.of(APPLICATION_ID) : List.of();
        }
        if (sql.startsWith("SELECT uuid, id FROM appbuilder_page")) {
            List<Object[]> rows = new ArrayList<>();
            rows.add(new Object[]{PAGE, 9042L});
            return rows;
        }
        if (sql.startsWith("SELECT role FROM menu_item_roles WHERE menu_item_id = :id")) {
            return roles.getOrDefault(params.get("id"), List.of());
        }
        return List.of();
    }

    private StagingImportService importer(List<Executed> executed) throws Exception {
        StagingImportService s = new StagingImportService(transactions());
        Field field = StagingImportService.class.getDeclaredField("entityManager");
        field.setAccessible(true);
        field.set(s, database(executed));
        return s;
    }

    private EntityManager database(List<Executed> executed) {
        return (EntityManager) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{EntityManager.class},
                (p, m, a) -> "createNativeQuery".equals(m.getName()) ? query(String.valueOf(a[0]), executed)
                        : standard(m.getReturnType()));
    }

    private Query query(String sql, List<Executed> executed) {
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
                        executed.add(new Executed(sql, new HashMap<>(params)));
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
