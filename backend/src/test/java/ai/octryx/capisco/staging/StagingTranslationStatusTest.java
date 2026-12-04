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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Staging carries the state of a translation into the next environment: what a person wrote stays manual there (a
 * synchronisation must not overwrite it after the move either), what was outdated stays outdated, and the glossary of
 * a language arrives with the language.
 */
class StagingTranslationStatusTest {

    /** One executed statement with its parameters. */
    private record Executed(String sql, Map<String, Object> params) { }

    @Test
    @DisplayName("Manual stays manual, outdated stays outdated, the rest arrives as machine translation; the glossary comes along")
    void statusAndGlossaryTravel() throws Exception {
        Map<String, String> files = new TreeMap<>();
        files.put("manifest.json", "{\"kinds\":[\"languages\",\"translations\"],\"failed\":[]}");
        files.put("languages/fr.json", "{\"languageCode\":\"fr\",\"languageName\":\"Fran\u00e7ais\",\"isActive\":true,"
                + "\"isDefault\":false,\"glossary\":{\"invoice\":\"facture\",\"follow-up\":\"relance\"}}");
        files.put("translations/translation.fr.json", "{\"namespace\":\"translation\",\"languageCode\":\"fr\","
                + "\"entries\":{\"a\":\"commandes\",\"b\":\"attribuer\",\"c\":\"ancienne facture\"},"
                + "\"manual\":[\"b\"],\"outdated\":[\"c\"]}");
        List<Executed> executed = new ArrayList<>();

        StagingImportService importer = new StagingImportService(transactions());
        set(importer, "entityManager", database(executed));
        importer.applyBundle(files, "tester", false, false);

        Map<String, Executed> inserts = new HashMap<>();
        for (Executed e : executed) {
            if (e.sql().startsWith("INSERT INTO translation_entries")) inserts.put(String.valueOf(e.params().get("k")), e);
        }
        assertEquals("machine", inserts.get("a").params().get("st"));
        assertNull(inserts.get("a").params().get("h"), "the fingerprint is computed after the run");
        assertEquals("manual", inserts.get("b").params().get("st"), "a person's translation stays manual");
        assertEquals("outdated", inserts.get("c").params().get("h"), "an outdated translation stays outdated");

        List<String> terms = executed.stream().filter(e -> e.sql().startsWith("INSERT INTO translation_glossary"))
                .map(e -> e.params().get("t") + "=" + e.params().get("x")).sorted().toList();
        assertEquals(List.of("follow-up=relance", "invoice=facture"), terms);
        assertTrue(executed.stream().anyMatch(e -> e.sql().startsWith("DELETE FROM translation_glossary")),
                "the file is the truth for the glossary of the language");
    }

    // ------------------------------------------------------------- Tooling

    private EntityManager database(List<Executed> executed) {
        return (EntityManager) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{EntityManager.class},
                (p, m, a) -> "createNativeQuery".equals(m.getName()) ? query(String.valueOf(a[0]), executed) : standard(m.getReturnType()));
    }

    private Query query(String sql, List<Executed> executed) {
        Map<String, Object> params = new HashMap<>();
        return (Query) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{Query.class},
                (p, m, a) -> switch (m.getName()) {
                    case "setParameter" -> {
                        if (a.length >= 2 && a[0] instanceof String name) params.put(name, a[1]);
                        yield p;
                    }
                    // A fresh environment: nothing stands here yet.
                    case "getResultList" -> List.of();
                    case "getSingleResult" -> null;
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

    private static void set(Object target, String field, Object value) throws Exception {
        Field f = target.getClass().getDeclaredField(field);
        f.setAccessible(true);
        f.set(target, value);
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
