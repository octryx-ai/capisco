package ai.octryx.capisco.i18n.sync;

import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.service.LanguageService;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.TransactionDefinition;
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
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Only English ships. Any other language is created by an administrator in the i18n module and translated there -
 * also when no machine translation (LLM gateway) is configured and no seed file exists for that language.
 */
class AddedLanguageByHandTest {

    @Test
    @DisplayName("An administrator adds a language without seed and without translator and translates it by hand")
    void aLanguageIsAddedAndTranslatedByHand() {
        List<TranslationEntry> rows = new ArrayList<>();
        rows.add(source("app.title", "Capisco"));
        rows.add(source("actions.save", "Save"));
        rows.add(source("actions.cancel", "Cancel"));
        List<Language> languages = new ArrayList<>();
        languages.add(english());

        // 1. Create the language: nothing is copied from anywhere, the language starts empty.
        LanguageService languageService = new LanguageService(languageRepository(languages));
        Language german = languageService.createLanguage(new Language("de", "Deutsch", true));
        assertEquals("de", german.getLanguageCode());
        assertEquals(2, languages.size());

        // 2. No translator configured: the synchronisation refuses with a message key (the controller catches it),
        //    nothing is written.
        LanguageSyncService sync = new LanguageSyncService(translationRepository(rows), unavailable(), noTransactions());
        IllegalStateException refused = assertThrows(IllegalStateException.class, () -> sync.start("de"));
        assertEquals("i18n.translatorUnavailable", refused.getMessage());
        assertEquals(3, rows.size());

        // 3. The translation list shows every English key as missing.
        TranslationEntryService entries = new TranslationEntryService(translationRepository(rows), usages());
        TranslationEntryService.Page missing = entries.list("de", "missing", null, 0, 50);
        assertEquals(3, missing.total());

        // 4. A person writes one translation by hand: it is stored as manual, fingerprinted with its English source.
        entries.update("de", "actions.save", "Speichern", "admin");
        TranslationEntry saved = rows.stream()
                .filter(e -> "de".equals(e.getLanguageCode()) && "actions.save".equals(e.getTranslationKey()))
                .findFirst().orElseThrow();
        assertEquals("Speichern", saved.getTranslationValue());
        assertEquals(TranslationStatus.MANUAL, saved.getStatus());
        assertEquals(TranslationStatus.hash("Save"), saved.getSourceHash());
        assertEquals("admin", saved.getUpdatedBy());

        LanguageSyncService.Stats stats = sync.stats("de");
        assertEquals(3, stats.sourceKeys());
        assertEquals(2, stats.missing(), "untranslated keys stay missing and show in English (the fallback)");
        assertEquals(1, stats.manual());
        assertEquals(0, stats.manualOutdated());
        assertNull(rows.stream().filter(e -> "de".equals(e.getLanguageCode()) && "app.title".equals(e.getTranslationKey()))
                .findFirst().orElse(null));
    }

    // ---------------------------------------------------------------- Helpers

    private static TranslationEntry source(String key, String value) {
        TranslationEntry e = new TranslationEntry("en", key, value, "translation");
        e.setStatus(TranslationStatus.SOURCE);
        return e;
    }

    private static Language english() {
        Language en = new Language("en", "English", true);
        en.setDefaultLanguage(true);
        return en;
    }

    private static MachineTranslator unavailable() {
        return new MachineTranslator() {
            public boolean available() { return false; }
            public String model() { return ""; }
            public List<String> translate(List<String> texts, String from, String to, Kind kind) {
                throw new AssertionError("no translator is configured");
            }
        };
    }

    private static LanguageRepository languageRepository(List<Language> languages) {
        return (LanguageRepository) Proxy.newProxyInstance(AddedLanguageByHandTest.class.getClassLoader(),
                new Class<?>[]{LanguageRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "existsByLanguageCode" -> languages.stream().anyMatch(l -> a[0].equals(l.getLanguageCode()));
                    case "findByLanguageCode" -> languages.stream().filter(l -> a[0].equals(l.getLanguageCode())).findFirst();
                    case "findByDefaultLanguageTrue" -> languages.stream().filter(Language::isDefaultLanguage).findFirst();
                    case "save" -> {
                        if (languages.stream().noneMatch(l -> l == a[0])) languages.add((Language) a[0]);
                        yield a[0];
                    }
                    case "findAll" -> List.copyOf(languages);
                    default -> fallback(m.getReturnType());
                });
    }

    private static TranslationRepository translationRepository(List<TranslationEntry> rows) {
        return (TranslationRepository) Proxy.newProxyInstance(AddedLanguageByHandTest.class.getClassLoader(),
                new Class<?>[]{TranslationRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByLanguageCode" -> rows.stream().filter(e -> a[0].equals(e.getLanguageCode())).toList();
                    case "findByLanguageCodeAndTranslationKeyIn" -> {
                        @SuppressWarnings("unchecked")
                        Collection<String> keys = (Collection<String>) a[1];
                        yield rows.stream().filter(e -> a[0].equals(e.getLanguageCode())
                                && keys.contains(e.getTranslationKey())).toList();
                    }
                    case "save" -> {
                        if (rows.stream().noneMatch(x -> x == a[0])) rows.add((TranslationEntry) a[0]);
                        yield a[0];
                    }
                    case "saveAll" -> {
                        @SuppressWarnings("unchecked")
                        Iterable<TranslationEntry> fresh = (Iterable<TranslationEntry>) a[0];
                        fresh.forEach(e -> { if (rows.stream().noneMatch(x -> x == e)) rows.add(e); });
                        yield rows;
                    }
                    default -> fallback(m.getReturnType());
                });
    }

    private static TranslationUsageRepository usages() {
        return (TranslationUsageRepository) Proxy.newProxyInstance(AddedLanguageByHandTest.class.getClassLoader(),
                new Class<?>[]{TranslationUsageRepository.class}, (p, m, a) -> fallback(m.getReturnType()));
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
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
