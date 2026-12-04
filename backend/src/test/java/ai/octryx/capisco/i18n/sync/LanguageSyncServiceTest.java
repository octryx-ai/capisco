package ai.octryx.capisco.i18n.sync;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * Synchronising a language: missing keys and machine translations of a changed source are translated, a person's
 * translation is never overwritten, a translation that broke a placeholder is not stored.
 */
class LanguageSyncServiceTest {

    @Test
    @DisplayName("Missing and outdated machine translations are translated; manual ones stay, also when outdated")
    void synchronisesWithoutTouchingManualTexts() throws Exception {
        List<TranslationEntry> rows = new ArrayList<>();
        rows.add(row("en", "a", "Tickets", TranslationStatus.SOURCE, null));
        rows.add(row("en", "b", "Mark urgent", TranslationStatus.SOURCE, null));
        rows.add(row("en", "c", "Assign", TranslationStatus.SOURCE, null));
        rows.add(row("en", "d", "{{n}} open", TranslationStatus.SOURCE, null));
        rows.add(row("de", "b", "Dringend alt", TranslationStatus.MACHINE, TranslationStatus.hash("Mark as urgent")));
        rows.add(row("de", "c", "Zuteilen (von Hand)", TranslationStatus.MANUAL, TranslationStatus.hash("Assign to")));

        LanguageSyncService sync = new LanguageSyncService(repository(rows), translator(), noTransactions());
        sync.start("de");
        waitFor(sync, "de");

        assertEquals("DE Tickets", value(rows, "de", "a"), "missing key translated");
        assertEquals("DE Mark urgent", value(rows, "de", "b"), "outdated machine translation translated again");
        assertEquals("Zuteilen (von Hand)", value(rows, "de", "c"), "manual translation never overwritten");
        assertNull(value(rows, "de", "d"), "a translation that lost its placeholder is not stored");
        assertEquals(TranslationStatus.hash("Mark urgent"), entry(rows, "de", "b").getSourceHash());

        LanguageSyncService.Stats stats = sync.stats("de");
        assertEquals(1, stats.missing());
        assertEquals(1, stats.manualOutdated(), "the manual text shows that its source changed");
        assertEquals(0, stats.outdated());
    }

    @Test
    @DisplayName("English (the source) is never shown as missing or outdated against itself")
    void sourceLanguageStatsCountNothingOutdated() {
        List<TranslationEntry> rows = new ArrayList<>();
        rows.add(row("en", "a", "Card", TranslationStatus.SOURCE, null));
        rows.add(row("en", "b", "Case list", TranslationStatus.MANUAL, null));

        LanguageSyncService.Stats stats = new LanguageSyncService(repository(rows), translator(), noTransactions()).stats("en");

        assertEquals(2, stats.sourceKeys());
        assertEquals(0, stats.missing());
        assertEquals(0, stats.outdated());
        assertEquals(1, stats.manual());
        assertEquals(0, stats.manualOutdated());
    }

    @Test
    @DisplayName("Help texts are translated with the help instruction; a page's own job touches only its keys")
    void helpKeysGetTheHelpKindAndPageJobsStayOnTheirKeys() throws Exception {
        List<TranslationEntry> rows = new ArrayList<>();
        rows.add(row("en", "a", "Tickets", TranslationStatus.SOURCE, null));
        rows.add(row("en", "help.tickets.b1", "Click {{1}}Save{{2}}", TranslationStatus.SOURCE, null));
        rows.add(row("en", "help.other.b2", "Other page", TranslationStatus.SOURCE, null));
        List<String> kinds = new java.util.concurrent.CopyOnWriteArrayList<>();
        MachineTranslator recording = new MachineTranslator() {
            public boolean available() { return true; }
            public String model() { return "fake"; }
            public List<String> translate(List<String> texts, String from, String to, Kind kind) {
                texts.forEach(t -> kinds.add(kind + ":" + t));
                return texts.stream().map(t -> t.toUpperCase()).toList();
            }
        };
        LanguageSyncService sync = new LanguageSyncService(repository(rows), recording, noTransactions());

        sync.startKeys("help:p1", List.of("en", "de"), List.of("help.tickets.b1"), false);
        waitFor(sync, "help:p1");
        assertEquals(List.of("HELP:Click {{1}}Save{{2}}"), kinds, "only the page's key, English is never a target");
        assertEquals("CLICK {{1}}SAVE{{2}}", value(rows, "de", "help.tickets.b1"));
        assertNull(value(rows, "de", "help.other.b2"));

        kinds.clear();
        sync.start("de");
        waitFor(sync, "de");
        assertEquals(java.util.Set.of("UI:Tickets", "HELP:Other page"), java.util.Set.copyOf(kinds), "the language button translates help too");
    }

    private static void waitFor(LanguageSyncService sync, String language) throws InterruptedException {
        for (int i = 0; i < 200; i++) {
            var job = sync.job(language);
            if (job != null && ("done".equals(job.state()) || "failed".equals(job.state()))) return;
            Thread.sleep(20);
        }
        throw new AssertionError("synchronisation did not finish");
    }

    private static MachineTranslator translator() {
        return new MachineTranslator() {
            public boolean available() { return true; }
            public String model() { return "fake"; }
            public List<String> translate(List<String> texts, String from, String to, Kind kind) {
                // The fake keeps placeholders except in one case, to show that such an answer is dropped.
                return texts.stream().map(t -> t.contains("{{") ? null : "DE " + t).toList();
            }
        };
    }

    private static TranslationEntry row(String lang, String key, String value, String status, String hash) {
        TranslationEntry e = new TranslationEntry(lang, key, value, "translation");
        e.setStatus(status);
        e.setSourceHash(hash);
        return e;
    }

    private static TranslationEntry entry(List<TranslationEntry> rows, String lang, String key) {
        return rows.stream().filter(e -> lang.equals(e.getLanguageCode()) && key.equals(e.getTranslationKey())).findFirst().orElse(null);
    }

    private static String value(List<TranslationEntry> rows, String lang, String key) {
        TranslationEntry e = entry(rows, lang, key);
        return e == null ? null : e.getTranslationValue();
    }

    private static TranslationRepository repository(List<TranslationEntry> rows) {
        return (TranslationRepository) Proxy.newProxyInstance(LanguageSyncServiceTest.class.getClassLoader(),
                new Class<?>[]{TranslationRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByLanguageCode" -> rows.stream().filter(e -> a[0].equals(e.getLanguageCode())).toList();
                    case "saveAll" -> {
                        @SuppressWarnings("unchecked")
                        Iterable<TranslationEntry> fresh = (Iterable<TranslationEntry>) a[0];
                        fresh.forEach(e -> { if (rows.stream().noneMatch(x -> x == e)) rows.add(e); });
                        yield rows;
                    }
                    default -> m.getReturnType() == Optional.class ? Optional.empty()
                            : Collection.class.isAssignableFrom(m.getReturnType()) ? List.of() : null;
                });
    }

    private static TransactionTemplate noTransactions() {
        return new TransactionTemplate(new AbstractPlatformTransactionManager() {
            @Override protected Object doGetTransaction() { return new Object(); }
            @Override protected void doBegin(Object transaction, TransactionDefinition definition) { }
            @Override protected void doCommit(DefaultTransactionStatus status) { }
            @Override protected void doRollback(DefaultTransactionStatus status) { }
        });
    }
}
