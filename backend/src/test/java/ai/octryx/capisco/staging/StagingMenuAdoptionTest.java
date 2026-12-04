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

/** A menu that both installations created for themselves arrives once. The case. */
class StagingMenuAdoptionTest {

    /** Rows here: id, uuid, type, path, title, application name, parent id. */
    private final List<Object[]> menu = new ArrayList<>(List.of(
            new Object[]{37L, "here-section", "section", null, "Inventory", "Inventory", null},
            new Object[]{38L, "here-servers", "item", "/inventory/servers", "Servers", "Inventory", 37L},
            new Object[]{60L, "here-own", "item", "/only-here", "Only here", null, null}));

    private static Map<String, String> repository() {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"menu\"],\"counts\":{\"menu\":2}}");
        files.put("menu/src-section.json", "{\"uuid\":\"src-section\",\"title\":\"Inventory\",\"type\":\"section\","
                + "\"position\":40,\"visible\":true,\"external\":false,\"applicationName\":\"Inventory\"}");
        files.put("menu/src-servers.json", "{\"uuid\":\"src-servers\",\"title\":\"Servers\",\"type\":\"item\","
                + "\"path\":\"/inventory/servers\",\"position\":10,\"visible\":true,\"external\":false,"
                + "\"parentUuid\":\"src-section\",\"applicationName\":\"Inventory\"}");
        return files;
    }

    @Test
    @DisplayName("The preview reads this installation's own copy as the repository's entry, not as new")
    void previewRecognisesTheEntry() throws Exception {
        var differences = importer(new ArrayList<>()).compare(repository(), true);
        assertTrue(differences.stream().filter(d -> "menu".equals(d.kind())).noneMatch(d -> "new".equals(d.verdict())),
                differences.toString());
        List<String> obsolete = differences.stream().filter(d -> "obsolete".equals(d.verdict())).map(d -> d.name()).toList();
        assertEquals(List.of("Only here"), obsolete, "only what the source really lacks is offered for removal");
    }

    @Test
    @DisplayName("An entry that is only adopted reads as unchanged; a real difference still reads as changed")
    void adoptedEntryIsNotAChange() throws Exception {
        var differences = importer(new ArrayList<>()).compare(repository(), false);
        assertEquals("unchanged", verdictOf(differences, "src-section"), differences.toString());
        assertEquals("unchanged", verdictOf(differences, "src-servers"), differences.toString());

        // The same entry with another position at the source: that IS a change, and only that is named.
        Map<String, String> moved = repository();
        moved.put("menu/src-servers.json", moved.get("menu/src-servers.json").replace("\"position\":10", "\"position\":20"));
        var afterMove = importer(new ArrayList<>()).compare(moved, false);
        assertEquals("changed", verdictOf(afterMove, "src-servers"), afterMove.toString());
        assertEquals(List.of("position: 10 -> 20"), afterMove.stream()
                .filter(d -> "src-servers".equals(d.identifier())).findFirst().orElseThrow().fields());
    }

    @Test
    @DisplayName("The import adopts the repository's uuids instead of adding a second menu")
    void importAdoptsInsteadOfAdding() throws Exception {
        List<String> executed = new ArrayList<>();
        Map<String, Object> result = importer(executed).applyBundle(repository(), "importer", false, true);
        assertEquals("src-section", uuidOf(37L));
        assertEquals("src-servers", uuidOf(38L));
        assertEquals("here-own", uuidOf(60L), "an entry at another place is not touched");
        assertFalse(executed.stream().anyMatch(s -> s.startsWith("INSERT INTO menu_items")), executed.toString());
        assertTrue(String.valueOf(result.get("notes")).contains("2 entries of this installation recognised"),
                String.valueOf(result.get("notes")));
    }

    // --------------------------------------------------------------- Tooling

    private static String verdictOf(List<StagingImportService.Difference> differences, String identifier) {
        return differences.stream().filter(d -> identifier.equals(d.identifier())).map(d -> d.verdict())
                .findFirst().orElse("(missing)");
    }

    /** The application the module's rows belong to here. */
    private static final long APPLICATION_ID = 7L;

    /** One column of a row here, as the comparison reads it field by field. */
    private Object column(Object[] row, String column) {
        return switch (column) {
            case "uuid" -> row[1];
            case "type" -> row[2];
            case "path" -> row[3];
            case "title" -> row[4];
            case "position" -> ((Number) row[0]).longValue() == 37L ? 40 : 10;
            case "visible" -> true;
            case "external" -> false;
            case "parent_id" -> row[6];
            case "application_id" -> row[5] == null ? null : APPLICATION_ID;
            default -> null;
        };
    }

    private String uuidOf(long id) {
        return menu.stream().filter(r -> r[0].equals(id)).map(r -> (String) r[1]).findFirst().orElseThrow();
    }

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

    /** A small stateful menu table: the queries the adoption and the comparison issue. */
    private List<?> answer(String sql, Map<String, Object> params) {
        if (sql.startsWith("SELECT m.id, m.uuid, m.type, m.path, m.title, a.name, p.title FROM menu_items m")) {
            List<Object[]> rows = new ArrayList<>();
            for (Object[] r : menu) {
                Object parentTitle = r[6] == null ? null
                        : menu.stream().filter(x -> x[0].equals(r[6])).map(x -> x[4]).findFirst().orElse(null);
                rows.add(new Object[]{r[0], r[1], r[2], r[3], r[4], r[5], parentTitle});
            }
            return rows;
        }
        if (sql.startsWith("SELECT id FROM menu_items WHERE uuid = :w")) {
            return menu.stream().filter(r -> r[1].equals(params.get("w"))).map(r -> r[0]).toList();
        }
        java.util.regex.Matcher field = java.util.regex.Pattern
                .compile("SELECT (\\w+) FROM menu_items WHERE id = :id").matcher(sql);
        if (field.matches()) {
            List<Object> hit = new ArrayList<>();
            menu.stream().filter(r -> r[0].equals(params.get("id"))).forEach(r -> hit.add(column(r, field.group(1))));
            return hit;
        }
        if (sql.startsWith("SELECT id FROM applications WHERE name = :w")) {
            return "Inventory".equals(params.get("w")) ? List.of(APPLICATION_ID) : List.of();
        }
        if (sql.startsWith("SELECT uuid, title, id FROM menu_items")) {
            List<Object[]> rows = new ArrayList<>();
            menu.forEach(r -> rows.add(new Object[]{r[1], r[4], r[0]}));
            return rows;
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
                        executed.add(sql);
                        if (sql.startsWith("UPDATE menu_items SET uuid = :u WHERE id = :id")) {
                            menu.stream().filter(r -> r[0].equals(params.get("id"))).forEach(r -> r[1] = params.get("u"));
                        }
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
