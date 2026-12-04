package ai.octryx.capisco.i18n;

import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Labels that code hands to the UI - data providers, page actions, connector types and their operations, columns and
 * parameters - are written once, as English text or as an i18n key. This resolves them for the reader: an i18n key
 * ({@code a.b.c}: dotted, no spaces) is looked up in the translation store in the request's language, then in English,
 * and shown as written when the store does not know it; anything else is English text and is shown as written.
 */
@Component
public class LabelTexts {

    /** The namespace the UI reads by default. */
    static final String NAMESPACE = "translation";
    static final Pattern KEY = Pattern.compile("[a-z][A-Za-z0-9_-]*(\\.[A-Za-z0-9_-]+)+");
    private static final long TTL_MS = 60_000;

    /** No translation store: every label as written (tests, tools). */
    public static final LabelTexts AS_WRITTEN = new LabelTexts((language, key) -> Optional.empty());

    /** (language, key) -> text; empty when the store does not know the key in that language. */
    @FunctionalInterface
    public interface Lookup {
        Optional<String> find(String language, String key);
    }

    private record Cached(String value, long until) {}

    private final Lookup lookup;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    @Autowired
    public LabelTexts(TranslationRepository translations) {
        this((language, key) -> translations.findByLanguageCodeAndNamespaceAndTranslationKey(language, NAMESPACE, key)
                .map(TranslationEntry::getTranslationValue));
    }

    public LabelTexts(Lookup lookup) {
        this.lookup = lookup;
    }

    /** Whether the label is an i18n key rather than text. */
    public static boolean isKey(String label) {
        return label != null && KEY.matcher(label).matches();
    }

    /** The label in the language of the current request. */
    public String resolve(String label) {
        return resolve(label, language());
    }

    /** The label in a language (ISO code); English, then the label itself, when the store has no text. */
    public String resolve(String label, String language) {
        if (!isKey(label)) return label;
        String lang = language == null || language.isBlank() ? "en" : language.toLowerCase(Locale.ROOT);
        String found = cached(lang, label);
        if (found == null && !"en".equals(lang)) found = cached("en", label);
        return found == null ? label : found;
    }

    /** The language of the current request (its locale), English without one. */
    public static String language() {
        Locale locale = LocaleContextHolder.getLocale();
        String lang = locale == null ? "" : locale.getLanguage();
        return lang == null || lang.isBlank() ? "en" : lang;
    }

    private String cached(String language, String key) {
        long now = System.currentTimeMillis();
        String id = language + "\u0000" + key;
        Cached hit = cache.get(id);
        if (hit != null && hit.until() > now) return hit.value();
        String value;
        try {
            value = lookup.find(language, key).filter(v -> !v.isBlank()).orElse(null);
        } catch (RuntimeException e) {
            value = null; // the store cannot be read: show the label as written, never fail a page for a text
        }
        if (cache.size() > 5000) cache.clear();
        cache.put(id, new Cached(value, now + TTL_MS));
        return value;
    }
}
