package ai.octryx.capisco.i18n.service;

import ai.octryx.capisco.i18n.model.Language;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class ContentLanguagesTest {

    static final ContentLanguages.Languages EN_DE_FR =
            new ContentLanguages.Languages(new LinkedHashSet<>(List.of("en", "de", "fr")), "en");

    @Test
    void paramThenAcceptLanguageThenDefault() {
        assertEquals("de", ContentLanguages.choose("de", "fr", EN_DE_FR).requested());
        assertEquals("fr", ContentLanguages.choose(null, "it-IT,fr;q=0.8,de;q=0.5", EN_DE_FR).requested());
        assertEquals("de", ContentLanguages.choose("DE-at", null, EN_DE_FR).requested());
        // an inactive or unknown code is skipped, not an error
        assertEquals("fr", ContentLanguages.choose("it", "fr", EN_DE_FR).requested());
        assertEquals("en", ContentLanguages.choose("xx", "garbage;;q=", EN_DE_FR).requested());
        assertEquals("en", ContentLanguages.choose(null, null, EN_DE_FR).requested());
    }

    @Test
    void missingTextFallsBackToDefaultLanguageAndSaysSo() {
        var choice = ContentLanguages.choose("de", null, EN_DE_FR);
        var exact = ContentLanguages.pick(Map.of("en", "Hello", "de", "Hallo"), choice);
        assertEquals("de", exact.language());
        assertFalse(exact.fallback());

        var fallback = ContentLanguages.pick(Map.of("en", "Hello"), choice);
        assertEquals("en", fallback.language());
        assertEquals("Hello", fallback.value());
        assertTrue(fallback.fallback());

        // neither requested nor default: something stable rather than nothing
        var any = ContentLanguages.pick(Map.of("fr", "Bonjour"), choice);
        assertEquals("fr", any.language());
        assertTrue(any.fallback());
        assertNull(ContentLanguages.pick(Map.of(), choice));
    }

    @Test
    void languagesComeFromTheTableAndANewLanguageIsAcceptedWithoutCodeChange() {
        Language en = new Language("en", "English", true);
        en.setDefaultLanguage(true);
        Language eo = new Language("eo", "Esperanto", true);
        var service = new ContentLanguages(new LanguageService(null) {
            @Override public List<Language> getActiveLanguages() { return List.of(en, eo); }
            @Override public Optional<Language> getDefaultLanguage() { return Optional.of(en); }
        });
        var current = service.current();
        assertEquals("en", current.defaultCode());
        assertTrue(current.isActive("eo"));
        assertEquals(List.of("de"), ContentLanguages.unknownCodes(new LinkedHashSet<>(List.of("eo", "de")), current));
    }
}
