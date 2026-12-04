package ai.octryx.capisco.i18n.service;

import ai.octryx.capisco.i18n.model.Language;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Picks the language for content that administrators write themselves (banners, help pages) - as opposed to the UI
 * wording in translations. The only source of languages is the table {@code languages}: what is active there can be
 * written and requested, nothing else.
 */
@Service
public class ContentLanguages {

    private final LanguageService languageService;

    public ContentLanguages(LanguageService languageService) {
        this.languageService = languageService;
    }

    /** The active languages and the default one, read once per request. */
    public record Languages(Set<String> activeCodes, String defaultCode) {
        public boolean isActive(String code) {
            return code != null && activeCodes.contains(code);
        }

        /**
         * The stored code a reader's code stands for: exact (ignoring case),
         * else by its first part ("fr-CA" finds "fr"). Null if none.
         */
        public String find(String code) {
            if (code == null || code.isBlank()) return null;
            String wanted = code.trim().replace('_', '-');
            for (String active : activeCodes) if (active.equalsIgnoreCase(wanted)) return active;
            int dash = wanted.indexOf('-');
            if (dash > 0) {
                String primary = wanted.substring(0, dash);
                for (String active : activeCodes) if (active.equalsIgnoreCase(primary)) return active;
            }
            return null;
        }
    }

    /** What the reader asked for, already narrowed to an active language. */
    public record Choice(String requested, String defaultCode) {}

    /** A text found for a choice; fallback = it is not in the requested language. */
    public record Picked<T>(String language, T value, boolean fallback) {}

    public Languages current() {
        List<Language> active = languageService.getActiveLanguages();
        Set<String> codes = new LinkedHashSet<>();
        for (Language language : active) codes.add(language.getLanguageCode());
        String defaultCode = languageService.getDefaultLanguage()
                .map(Language::getLanguageCode)
                .orElse(codes.isEmpty() ? "en" : codes.iterator().next());
        codes.add(defaultCode); // the default language is always writable
        return new Languages(codes, defaultCode);
    }

    public Choice choose(String lang, String acceptLanguage) {
        return choose(lang, acceptLanguage, current());
    }

    /** Pure rule, see the class comment. */
    public static Choice choose(String lang, String acceptLanguage, Languages languages) {
        String fromParam = languages.find(lang);
        if (fromParam != null) return new Choice(fromParam, languages.defaultCode());
        if (acceptLanguage != null && !acceptLanguage.isBlank()) {
            try {
                for (Locale.LanguageRange range : Locale.LanguageRange.parse(acceptLanguage)) {
                    String code = languages.find(range.getRange());
                    if (code != null) return new Choice(code, languages.defaultCode());
                }
            } catch (IllegalArgumentException ignored) {
                // a broken header is not the reader's fault - use the default language
            }
        }
        return new Choice(languages.defaultCode(), languages.defaultCode());
    }

    /**
     * Takes the requested language, else the default language, else whatever
     * exists (sorted, so the answer is stable). Empty map -> null.
     */
    public static <T> Picked<T> pick(Map<String, T> byLanguage, Choice choice) {
        if (byLanguage == null || byLanguage.isEmpty()) return null;
        if (byLanguage.containsKey(choice.requested())) {
            return new Picked<>(choice.requested(), byLanguage.get(choice.requested()), false);
        }
        if (byLanguage.containsKey(choice.defaultCode())) {
            return new Picked<>(choice.defaultCode(), byLanguage.get(choice.defaultCode()), true);
        }
        var first = new TreeMap<>(byLanguage).firstEntry();
        return new Picked<>(first.getKey(), first.getValue(), true);
    }

    /** Codes that are not active languages - empty means all are fine. */
    public static List<String> unknownCodes(Set<String> codes, Languages languages) {
        List<String> unknown = new ArrayList<>();
        for (String code : codes) if (!languages.isActive(code)) unknown.add(code);
        return unknown;
    }
}
