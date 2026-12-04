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
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A translation file that disappears from the source has to go in the target. What was missing. */
class StagingTranslationCleanupTest {

    /** The query the cleanup uses to find the blocks present here. */
    private static final String BLOCK_QUERY =
            "SELECT namespace, language_code FROM translation_entries";

    /** Two blocks stand in the target: area and language. */
    private static final Object[] BLOCK_KEEP = {"orders", "en"};
    private static final Object[] BLOCK_DROPPED = {"legacy", "de"};

    // ------------------------------------------------------------ The core

    @Test
    @DisplayName("A block the repository no longer knows is offered as surplus")
    void aDroppedBlockShowsInThePreview() throws Exception {
        var differences = importer(new ArrayList<>()).compare(repositoryWithOnly("orders", "en"), true);

        var surplus = differences.stream()
                .filter(u -> "obsolete".equals(u.verdict()))
                .filter(u -> "translations".equals(u.kind()))
                .toList();

        assertEquals(1, surplus.size(), differences.toString());
        assertEquals("legacy / de", surplus.get(0).identifier());
    }

    @Test
    @DisplayName("A block the repository no longer knows is deleted")
    void aDroppedBlockIsDeleted() throws Exception {
        List<String> executed = new ArrayList<>();

        Map<String, Object> cleanedUp =
                importer(executed).cleanUp(repositoryWithOnly("orders", "en"));

        assertEquals(1, cleanedUp.get("deleted"));
        assertTrue(executed.stream().anyMatch(s ->
                        s.contains("DELETE FROM translation_entries")
                                && s.contains("namespace = :n")
                                && s.contains("language_code = :s")),
                "the block has to be deleted over BOTH values: " + executed);
    }

    @Test
    @DisplayName("A block the repository still carries stays standing")
    void anExistingBlockStays() throws Exception {
        List<String> executed = new ArrayList<>();

        // Both blocks are in the repository - there is nothing to take away.
        Map<String, Object> cleanedUp = importer(executed)
                .cleanUp(repositoryWithOnly("orders", "en", "legacy", "de"));

        assertEquals(0, cleanedUp.get("deleted"));
        assertFalse(executed.stream().anyMatch(s -> s.contains("DELETE FROM translation_entries")),
                executed.toString());
    }

    /**
     * The export sanitises area and language for the file system ({@code [^A-Za-z0-9._-]} becomes {@code _}) - so the
     * area cannot be recovered from the file name. Whoever reads the identifier out of it anyway takes two different
     * areas for the same one and deletes the wrong block.
     */
    @Test
    @DisplayName("The identifier comes from the content, not from the file name")
    void theKeyComesFromTheContent() throws Exception {
        // Both areas yield the same file name ("a_b").
        Map<String, String> files = freshRepository();
        files.put("translations/a_b.de.json", block("a b", "de"));
        List<String> executed = new ArrayList<>();

        // The target holds "a.b"/de and "a b"/de. Only "a b"/de is in the repository, "a.b"/de has to go - although
        // both file names look alike.
        Map<String, Object> cleanedUp = importer(executed,
                List.of(new Object[]{"a.b", "de"}, new Object[]{"a b", "de"})).cleanUp(files);

        assertEquals(1, cleanedUp.get("deleted"),
                "exactly the block the repository does not know");
    }

    @Test
    @DisplayName("Without mirroring nothing is offered - adding never deletes")
    void nothingWithoutMirroring() throws Exception {
        var differences = importer(new ArrayList<>()).compare(repositoryWithOnly("orders", "en"), false);

        assertTrue(differences.stream().noneMatch(u -> "obsolete".equals(u.verdict())),
                differences.toString());
    }

    // ------------------------------------------------- The delete protection

    /**
     * The most important assurance in this file. If the export of the texts fails, the kind is not covered - then NO
     * files are present, and without this protection every block in the target would be "no longer present in the
     * repository".
     */
    @Test
    @DisplayName("A failed export of the texts: nothing is deleted")
    void aFailedExportDeletesNothing() throws Exception {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json",
                "{\"kinds\":[\"translations\"],\"failed\":[\"translations\"]}");
        List<String> executed = new ArrayList<>();

        Map<String, Object> cleanedUp = importer(executed).cleanUp(files);

        assertEquals(0, cleanedUp.get("deleted"));
        assertFalse(executed.stream().anyMatch(s -> s.contains("DELETE FROM translation_entries")),
                executed.toString());
    }

    @Test
    @DisplayName("A kind that is not in the manifest: the texts stay untouched")
    void aKindThatIsNotCoveredStays() throws Exception {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"pages\"],\"failed\":[]}");
        List<String> executed = new ArrayList<>();

        Map<String, Object> cleanedUp = importer(executed).cleanUp(files);

        assertFalse(executed.stream().anyMatch(s -> s.contains("DELETE FROM translation_entries")),
                executed.toString());
        assertEquals(0, cleanedUp.get("deleted"));
    }

    /**
     * An unreadable file does not say which block it contains. Reading it as "not present" would mean deleting the
     * corresponding block - better to touch nothing.
     */
    @Test
    @DisplayName("An unreadable translation file: nothing is deleted")
    void anUnreadableFileDeletesNothing() throws Exception {
        Map<String, String> files = freshRepository();
        files.put("translations/orders.en.json", "{ broken");
        List<String> executed = new ArrayList<>();

        Map<String, Object> cleanedUp = importer(executed).cleanUp(files);

        assertEquals(0, cleanedUp.get("deleted"));
        assertFalse(executed.stream().anyMatch(s -> s.contains("DELETE FROM translation_entries")),
                executed.toString());
    }

    // --------------------------------------------------------------- Setup

    /** A directory that covers the texts, and nothing else. */
    private Map<String, String> freshRepository() {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"translations\"],\"failed\":[]}");
        return files;
    }

    /** A repository with exactly the given area/language pairs. */
    private Map<String, String> repositoryWithOnly(String... pairs) {
        Map<String, String> files = freshRepository();
        for (int i = 0; i < pairs.length; i += 2) {
            files.put("translations/" + pairs[i] + "." + pairs[i + 1] + ".json",
                    block(pairs[i], pairs[i + 1]));
        }
        return files;
    }

    private String block(String area, String language) {
        return "{\"namespace\":\"" + area + "\",\"languageCode\":\"" + language
                + "\",\"entries\":{\"titel\":\"Text\"}}";
    }

    private StagingImportService importer(List<String> executed) throws Exception {
        return importer(executed, List.of(BLOCK_KEEP, BLOCK_DROPPED));
    }

    /** A target environment in which the given blocks stand. */
    private StagingImportService importer(List<String> executed, List<Object[]> blocks)
            throws Exception {
        StagingImportService importBundle = new StagingImportService(transactions());
        set(importBundle, "entityManager", database(sql ->
                sql.startsWith(BLOCK_QUERY) ? blocks : List.of(), executed));
        return importBundle;
    }

    // ------------------------------------------------------------- Tooling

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

    /** Not used, but documents the shape of the rows from BLOCK_QUERY. */
    @SuppressWarnings("unused")
    private static List<Object[]> oneBlock(Object[] row) {
        return Collections.singletonList(row);
    }
}
