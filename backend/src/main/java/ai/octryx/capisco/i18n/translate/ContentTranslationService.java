package ai.octryx.capisco.i18n.translate;

import ai.octryx.capisco.i18n.model.ContentTranslation;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.repository.ContentTranslationRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Translates dynamic content - texts without a key, such as reports or notes - into the viewer's language. Every text
 * is translated once per language and then served from {@code content_translations}; only what is not there yet goes to
 * the model.
 */
@Service
public class ContentTranslationService {

    static final int MAX_TEXTS = 100;
    static final int MAX_CHARS = 20_000;

    private final ContentTranslationRepository cache;
    private final MachineTranslator translator;

    public ContentTranslationService(ContentTranslationRepository cache, MachineTranslator translator) {
        this.cache = cache;
        this.translator = translator;
    }

    /** Translations in the order of {@code texts}; an entry stays null where no translation could be made. */
    public List<String> translate(List<String> texts, String language) throws InterruptedException {
        if (texts.size() > MAX_TEXTS || texts.stream().mapToInt(t -> t == null ? 0 : t.length()).sum() > MAX_CHARS) {
            throw new IllegalArgumentException("Too much text for one request");
        }
        Map<String, String> hashOf = new LinkedHashMap<>();
        for (String t : texts) if (t != null && !t.isBlank()) hashOf.putIfAbsent(t, TranslationStatus.hash(t.strip()));
        Map<String, String> known = new HashMap<>();
        for (ContentTranslation c : cache.findByLanguageCodeAndSourceHashIn(language, hashOf.values())) {
            known.put(c.getSourceHash(), c.getText());
        }
        List<String> open = hashOf.keySet().stream().filter(t -> !known.containsKey(hashOf.get(t))).toList();
        if (!open.isEmpty() && translator.available()) {
            List<String> out = translator.translate(open, "auto", language, MachineTranslator.Kind.CONTENT);
            List<ContentTranslation> write = new ArrayList<>();
            for (int i = 0; i < open.size(); i++) {
                if (out.get(i) == null) continue;
                known.put(hashOf.get(open.get(i)), out.get(i));
                write.add(new ContentTranslation(hashOf.get(open.get(i)), language, out.get(i), translator.model()));
            }
            try {
                cache.saveAll(write);
            } catch (RuntimeException raced) {
                // Two viewers translated the same text at the same moment; the other one's row is just as good.
            }
        }
        List<String> result = new ArrayList<>(texts.size());
        for (String t : texts) result.add(t == null || t.isBlank() ? t : known.get(hashOf.get(t)));
        return result;
    }
}
