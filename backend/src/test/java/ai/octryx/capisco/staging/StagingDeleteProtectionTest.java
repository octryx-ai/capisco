package ai.octryx.capisco.staging;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.staging.service.StagingExportService;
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
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A read error while exporting must not delete anything in the next environment. The case this test pins down. */
class StagingDeleteProtectionTest {

    /** The query the export uses to read the kind "pages". */
    private static final String PAGES_QUERY = "FROM appbuilder_page t";

    /** The page that stands in the target environment: uuid, name, id. */
    private static final Object[] PAGE_THERE = {"p-1", "Sales Overview", 7L};

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    @DisplayName("A failed kind: the manifest does not name it as covered")
    void aFailedKindIsNotInTheIndex() throws Exception {
        var export = exportWithError(true);

        assertTrue(export.failed().contains("pages"),
                "the error while reading the pages has to be reported");

        var index = mapper.readTree(export.files().get("manifest.json"));
        List<String> covered = new ArrayList<>();
        index.withArray("kinds").forEach(n -> covered.add(n.asText()));
        List<String> failed = new ArrayList<>();
        index.withArray("failed").forEach(n -> failed.add(n.asText()));

        assertFalse(covered.contains("pages"),
                "a kind whose export failed must not count as covered");
        assertTrue(failed.contains("pages"),
                "the error has to be in the index, otherwise it stays invisible");
        assertTrue(covered.contains("workflows"),
                "the remaining kinds are intact and stay covered");
    }

    @Test
    @DisplayName("A failed kind: the mirroring import deletes none of it")
    void aFailedKindIsNotCleanedUp() throws Exception {
        Map<String, String> files = exportWithError(true).files();

        List<String> executed = new ArrayList<>();
        StagingImportService importBundle = importer(executed);

        var differences = importBundle.compare(files, true);
        assertTrue(differences.stream().noneMatch(u -> "obsolete".equals(u.verdict())),
                "the preview must not offer the page as surplus");

        Map<String, Object> cleanedUp = importBundle.cleanUp(files);

        assertEquals(0, cleanedUp.get("deleted"),
                "a read error on the source must not turn into a deletion here");
        assertFalse(executed.stream().anyMatch(s -> s.contains("DELETE FROM appbuilder_page")),
                "no delete statement may be issued against the pages");
    }

    @Test
    @DisplayName("A healthy export: the orphaned page still disappears")
    void aHealthyExportStillCleansUp() throws Exception {
        // Without the error "pages" is covered and empty - then the page IS superfluous here, and mirroring means
        // taking it away. Without this half, the test could also be made green by not cleaning up at all.
        Map<String, String> files = exportWithError(false).files();

        List<String> executed = new ArrayList<>();
        Map<String, Object> cleanedUp = importer(executed).cleanUp(files);

        assertEquals(1, cleanedUp.get("deleted"),
                "what the source covered and no longer knows has to give way here");
        assertTrue(executed.stream().anyMatch(s -> s.contains("DELETE FROM appbuilder_page")),
                "the deletion really has to be issued");
    }

    @Test
    @DisplayName("An old manifest without 'failed': an empty kind still deletes")
    void anOldDirectoryStaysReadable() throws Exception {
        // A repository written by an older version does not know the field "failed". It has to stay readable
        // regardless - otherwise every existing repository would be ineffective after this change.
        Map<String, String> files = new java.util.TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"pages\"],\"counts\":{\"pages\":0}}");

        List<String> executed = new ArrayList<>();
        Map<String, Object> cleanedUp = importer(executed).cleanUp(files);

        assertEquals(1, cleanedUp.get("deleted"));
    }

    // --------------------------------------------------------------- Setup

    /** An export in which the kind "pages" fails (or does not). */
    private StagingExportService.Export exportWithError(boolean pagesFail) throws Exception {
        StagingExportService export = new StagingExportService();
        set(export, "entityManager", database(sql -> {
            if (pagesFail && sql.contains(PAGES_QUERY)) {
                // This is what an abort in the middle of reading looks like - a lock, a network hang, a column that
                // is not there right now.
                throw new IllegalStateException("could not extract ResultSet");
            }
            return List.of();
        }, new ArrayList<>()));
        return export.collect();
    }

    /** A target environment in which exactly one page stands. */
    private StagingImportService importer(List<String> executed) throws Exception {
        StagingImportService importBundle = new StagingImportService(transactions());
        set(importBundle, "entityManager", database(sql -> {
            if (sql.startsWith("SELECT uuid, name, id FROM appbuilder_page")) {
                // singletonList, not List.of: List.of would read the Object[] as an argument list and split the row
                // into three rows.
                return java.util.Collections.singletonList(PAGE_THERE);
            }
            return List.of();
        }, executed));
        return importBundle;
    }

    // -------------------------------------------------------------- Tooling

    /** A database that answers a query with exactly what the mapping says - and logs every writing statement. */
    private EntityManager database(Function<String, List<?>> response, List<String> executed) {
        return (EntityManager) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{EntityManager.class},
                (p, m, a) -> "createNativeQuery".equals(m.getName())
                        ? query(String.valueOf(a[0]), response, executed)
                        : standard(m.getReturnType()));
    }

    private Query query(String sql, Function<String, List<?>> response, List<String> executed) {
        return (Query) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{Query.class},
                (p, m, a) -> switch (m.getName()) {
                    case "setParameter" -> p;
                    case "getResultList" -> response.apply(sql);
                    case "getSingleResult" -> {
                        List<?> hits = response.apply(sql);
                        yield hits.isEmpty() ? null : hits.get(0);
                    }
                    case "executeUpdate" -> {
                        executed.add(sql);
                        yield 1;
                    }
                    default -> standard(m.getReturnType());
                });
    }

    /** Transactions that do nothing - only WHAT is issued counts here. */
    private PlatformTransactionManager transactions() {
        TransactionStatus stand = (TransactionStatus) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TransactionStatus.class},
                (p, m, a) -> standard(m.getReturnType()));
        return (PlatformTransactionManager) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{PlatformTransactionManager.class},
                (p, m, a) -> "getTransaction".equals(m.getName()) ? stand : null);
    }

    private static void set(Object target, String fieldName, Object value) throws Exception {
        Field field = target.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        field.set(target, value);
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
