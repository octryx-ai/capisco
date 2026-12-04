package ai.octryx.capisco.i18n;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import ai.octryx.capisco.i18n.repository.NamespaceRepository;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import com.fasterxml.jackson.databind.JsonNode;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.Resource;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The shipped English text reaches a fresh installation on its own, and only English ships.
 * The seed inserts and refreshes source texts but never costs an administrator a text they wrote.
 */
class TranslationSeedInitializerTest {

    @Test
    @DisplayName("A fresh installation gets the English source text out of the seed - and no other language")
    void aFreshInstallGetsItsText() {
        Store store = new Store();

        initialiser(store).run();

        assertTrue(store.entries.size() > 1000,
                "expected the whole corpus, got " + store.entries.size());
        assertEquals(Set.of("en"), languageCodes(store));
        assertTrue(store.languages.get(0).isDefaultLanguage(), "English is the default language of a fresh installation");
        assertNotNull(value(store, "en", "pageCheck.title"));
        assertTrue(store.entries.stream().allMatch(e -> "en".equals(e.getLanguageCode())),
                "the seed writes English rows only");
        assertTrue(store.entries.stream().allMatch(e -> TranslationStatus.SOURCE.equals(e.getStatus())));
    }

    @Test
    @DisplayName("Only the English seed ships")
    void onlyTheEnglishSeedShips() throws Exception {
        assertEquals(List.of("en"), TranslationSeedInitializer.SEED_LANGUAGES);
        for (String code : List.of("de", "fr", "it", "es")) {
            assertEquals(null, TranslationSeeds.load(new ObjectMapper(), code),
                    "a translation bundle for " + code + " must not ship - languages are added in the i18n module");
        }
    }

    @Test
    @DisplayName("The English seed is split into small files and consistent: no empty text, no key twice")
    void theEnglishSeedIsSelfConsistent() throws Exception {
        for (Resource file : TranslationSeeds.files("en")) {
            try (InputStream in = file.getInputStream()) {
                long lines = new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().count();
                assertTrue(lines <= 1000, file.getFilename() + " has " + lines + " lines");
            }
        }
        JsonNode seed = TranslationSeeds.load(new ObjectMapper(), "en");
        assertEquals("en", seed.path("languageCode").asText());
        assertEquals(Set.of("core", "translation"), toSet(seed.path("translations").fieldNames()));
        Set<String> seen = new java.util.HashSet<>();
        Set<String> twice = new java.util.TreeSet<>();
        Set<String> empty = new java.util.TreeSet<>();
        seed.path("translations").fields().forEachRemaining(ns -> ns.getValue().fields().forEachRemaining(k -> {
            if (!seen.add(k.getKey())) twice.add(k.getKey());
            if (!k.getValue().isTextual() || k.getValue().asText().isBlank()) empty.add(k.getKey());
        }));
        assertTrue(seen.size() > 9000, "expected the whole corpus, got " + seen.size());
        assertEquals(Set.of(), twice, "keys in more than one namespace");
        assertEquals(Set.of(), empty, "keys without an English text");
    }

    @Test
    @DisplayName("A second start adds nothing")
    void aSecondStartAddsNothing() {
        Store store = new Store();
        TranslationSeedInitializer initialiser = initialiser(store);

        initialiser.run();
        int afterTheFirst = store.entries.size();
        initialiser.run();

        assertEquals(afterTheFirst, store.entries.size());
    }

    @Test
    @DisplayName("A language an administrator added is left alone: its texts survive, nothing is added to it")
    void anAddedLanguageIsNotTouched() {
        Store store = new Store();
        TranslationSeedInitializer initialiser = initialiser(store);
        initialiser.run();
        // An administrator registers German and translates one text by hand.
        store.languages.add(new Language("de", "Deutsch", true));
        TranslationEntry german = new TranslationEntry("de", "pageCheck.title", "Seite pr\u00fcfen", "translation");
        german.setStatus(TranslationStatus.MANUAL);
        store.entries.add(german);
        int before = store.entries.size();

        initialiser.run();

        assertEquals(before, store.entries.size());
        assertEquals("Seite pr\u00fcfen", value(store, "de", "pageCheck.title"));
        assertEquals(TranslationStatus.MANUAL, german.getStatus());
        assertEquals(null, value(store, "de", "pageCheck.runAgain"), "the seed does not fill an added language");
    }

    @Test
    @DisplayName("A key the database does not have yet is added to it")
    void aNewKeyStillArrives() {
        // An installation that already carries text gets the new keys without losing what it has.
        Store store = new Store();
        TranslationEntry own = new TranslationEntry("en", "pageCheck.title", "By hand", "translation");
        own.setStatus(TranslationStatus.MANUAL);
        store.entries.add(own);

        initialiser(store).run();

        assertEquals("By hand", value(store, "en", "pageCheck.title"));
        assertNotNull(value(store, "en", "pageCheck.runAgain"));
    }

    @Test
    @DisplayName("English is the source: a changed English text of a release replaces the old one, the translation turns outdated")
    void aChangedEnglishSourceArrivesAndOutdatesItsTranslation() {
        Store store = new Store();
        TranslationSeedInitializer initialiser = initialiser(store);
        initialiser.run();
        TranslationEntry english = entry(store, "en", "pageCheck.title");
        String shipped = english.getTranslationValue();
        assertEquals(TranslationStatus.SOURCE, english.getStatus());

        // The installation still has an older English wording; a language added there was translated from that one.
        english.setTranslationValue("An older wording");
        TranslationEntry german = new TranslationEntry("de", "pageCheck.title", "Eine \u00e4ltere Fassung", "translation");
        german.setStatus(TranslationStatus.MACHINE);
        german.setSourceHash(TranslationStatus.hash("An older wording"));
        store.entries.add(german);

        initialiser.run();

        assertEquals(shipped, english.getTranslationValue(), "the release's English text wins over an older one");
        assertNotEquals(TranslationStatus.hash(english.getTranslationValue()), german.getSourceHash(),
                "a translation made from the old wording shows as outdated");
    }

    @Test
    @DisplayName("An English text a person changed is not reset by the next release")
    void aManualEnglishTextSurvives() {
        Store store = new Store();
        TranslationSeedInitializer initialiser = initialiser(store);
        initialiser.run();
        TranslationEntry english = entry(store, "en", "pageCheck.title");
        english.setTranslationValue("Review the page");
        english.setStatus(TranslationStatus.MANUAL);

        initialiser.run();

        assertEquals("Review the page", english.getTranslationValue());
    }

    @Test
    @DisplayName("Rows from before the status existed get one: English the source, the rest machine with the current fingerprint")
    void oldRowsAreBackfilled() {
        Store store = new Store();
        store.entries.add(new TranslationEntry("en", "x.old", "Old", "translation"));
        store.entries.add(new TranslationEntry("de", "x.old", "Alt", "translation"));

        initialiser(store).run();

        assertEquals(TranslationStatus.SOURCE, entry(store, "en", "x.old").getStatus());
        assertEquals(TranslationStatus.MACHINE, entry(store, "de", "x.old").getStatus());
        assertEquals(TranslationStatus.hash("Old"), entry(store, "de", "x.old").getSourceHash());
    }

    @Test
    @DisplayName("First start with the status: an English text a person had changed is kept, not overwritten by the release")
    void anEnglishTextEditedBeforeTheStatusSurvivesTheFirstStart() {
        Store store = new Store();
        store.entries.add(new TranslationEntry("en", "pageCheck.title", "Our own wording", "translation"));

        initialiser(store).run();

        assertEquals("Our own wording", value(store, "en", "pageCheck.title"));
        assertEquals(TranslationStatus.MANUAL, entry(store, "en", "pageCheck.title").getStatus());
    }

    @Test
    @DisplayName("The namespace holding text seen only after login stays private")
    void theCoreNamespaceIsNotPublic() {
        Store store = new Store();

        initialiser(store).run();

        Namespace core = store.namespaces.stream()
                .filter(n -> "core".equals(n.getNamespaceKey())).findFirst().orElseThrow();
        assertFalse(core.isPublic());
        Namespace general = store.namespaces.stream()
                .filter(n -> "translation".equals(n.getNamespaceKey())).findFirst().orElseThrow();
        // Without this the sign-in screen has no labels before anybody is signed in.
        assertTrue(general.isPublic());
    }

    @Test
    @DisplayName("A namespace an administrator made private is not turned public again")
    void anExistingNamespaceKeepsItsVisibility() {
        Store store = new Store();
        store.namespaces.add(new Namespace("translation", "General", "by hand", false));

        initialiser(store).run();

        assertFalse(store.namespaces.stream()
                .filter(n -> "translation".equals(n.getNamespaceKey())).findFirst().orElseThrow()
                .isPublic());
    }

    private static final class Store {
        final List<TranslationEntry> entries = new ArrayList<>();
        final List<Language> languages = new ArrayList<>();
        final List<Namespace> namespaces = new ArrayList<>();
    }

    private static Set<String> languageCodes(Store store) {
        return store.languages.stream().map(Language::getLanguageCode).collect(Collectors.toSet());
    }

    private static Set<String> toSet(java.util.Iterator<String> names) {
        Set<String> out = new java.util.TreeSet<>();
        names.forEachRemaining(out::add);
        return out;
    }

    private static TranslationEntry entry(Store store, String language, String key) {
        return store.entries.stream()
                .filter(e -> language.equals(e.getLanguageCode()) && key.equals(e.getTranslationKey()))
                .findFirst().orElseThrow();
    }

    private static String value(Store store, String language, String key) {
        return store.entries.stream()
                .filter(e -> language.equals(e.getLanguageCode()) && key.equals(e.getTranslationKey()))
                .map(TranslationEntry::getTranslationValue)
                .findFirst().orElse(null);
    }

    private TranslationSeedInitializer initialiser(Store store) {
        return new TranslationSeedInitializer(
                translationStore(store), languageStore(store), namespaceStore(store), new ObjectMapper());
    }

    private TranslationRepository translationStore(Store store) {
        return (TranslationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TranslationRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findByLanguageCode" -> store.entries.stream()
                            .filter(e -> a[0].equals(e.getLanguageCode())).toList();
                    case "saveAll" -> {
                        @SuppressWarnings("unchecked")
                        Iterable<TranslationEntry> fresh = (Iterable<TranslationEntry>) a[0];
                        // Like the database: saving a row that is already there updates it, it is not added twice.
                        fresh.forEach(e -> { if (store.entries.stream().noneMatch(x -> x == e)) store.entries.add(e); });
                        yield store.entries;
                    }
                    case "count" -> (long) store.entries.size();
                    case "findAll" -> List.copyOf(store.entries);
                    default -> fallback(m.getReturnType());
                });
    }

    private LanguageRepository languageStore(Store store) {
        return (LanguageRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{LanguageRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "existsByLanguageCode" -> store.languages.stream()
                            .anyMatch(l -> a[0].equals(l.getLanguageCode()));
                    case "findByLanguageCode" -> store.languages.stream()
                            .filter(l -> a[0].equals(l.getLanguageCode())).findFirst();
                    case "findByDefaultLanguageTrue" -> store.languages.stream()
                            .filter(Language::isDefaultLanguage).findFirst();
                    case "save" -> {
                        store.languages.add((Language) a[0]);
                        yield a[0];
                    }
                    case "findAll" -> List.copyOf(store.languages);
                    default -> fallback(m.getReturnType());
                });
    }

    private NamespaceRepository namespaceStore(Store store) {
        return (NamespaceRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{NamespaceRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findByNamespaceKey" -> store.namespaces.stream()
                            .filter(n -> a[0].equals(n.getNamespaceKey())).findFirst();
                    case "existsByNamespaceKey" -> store.namespaces.stream()
                            .anyMatch(n -> a[0].equals(n.getNamespaceKey()));
                    case "save" -> {
                        store.namespaces.add((Namespace) a[0]);
                        yield a[0];
                    }
                    case "findAll" -> List.copyOf(store.namespaces);
                    default -> fallback(m.getReturnType());
                });
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
