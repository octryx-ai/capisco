package ai.octryx.capisco.workspace;

import ai.octryx.capisco.i18n.service.TranslationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/** Puts a workspace's typed name and description into the translation store under {@code workspace.<key>.*}. Never fails a save. */
@Component
public class AppWorkspaceTexts {
    private static final Logger log = LoggerFactory.getLogger(AppWorkspaceTexts.class);
    static final String NAMESPACE = "translation";
    static final String SOURCE_LANGUAGE = "en";

    private final TranslationService translations;

    public AppWorkspaceTexts(TranslationService translations) { this.translations = translations; }

    public static String key(String workspaceKey, String part) { return "workspace." + workspaceKey + "." + part; }

    /** Key -> text for one workspace; a blank description is left out. */
    static Map<String, String> textsOf(AppWorkspace ws) {
        Map<String, String> texts = new LinkedHashMap<>();
        texts.put(key(ws.getKey(), "name"), ws.getName());
        if (ws.getDescription() != null && !ws.getDescription().isBlank()) texts.put(key(ws.getKey(), "description"), ws.getDescription());
        return texts;
    }

    /** Stores the English source texts, dropping stale translations of changed keys; returns how many were stored. */
    public int register(AppWorkspace ws) {
        int stored = 0;
        if (ws.getDescription() == null || ws.getDescription().isBlank()) removeKey(key(ws.getKey(), "description"));
        for (Map.Entry<String, String> text : textsOf(ws).entrySet()) {
            try {
                String before = translations.getTranslation(SOURCE_LANGUAGE, NAMESPACE, text.getKey());
                if (before != null && !before.equals(text.getValue())) dropTranslations(text.getKey());
                translations.saveTranslation(SOURCE_LANGUAGE, NAMESPACE, text.getKey(), text.getValue());
                stored++;
            } catch (RuntimeException notStored) {
                log.warn("Workspace text {} not stored for translation: {}", text.getKey(), notStored.getMessage());
            }
        }
        return stored;
    }

    /** Removes every language of a deleted workspace's texts. */
    public void remove(String workspaceKey) {
        removeKey(key(workspaceKey, "name"));
        removeKey(key(workspaceKey, "description"));
    }

    private void dropTranslations(String key) {
        for (String language : languages()) if (!SOURCE_LANGUAGE.equals(language)) delete(language, key);
    }

    private void removeKey(String key) {
        for (String language : languages()) delete(language, key);
    }

    private java.util.Set<String> languages() {
        try { return translations.getAllLanguages(); } catch (RuntimeException e) { return java.util.Set.of(); }
    }

    private void delete(String language, String key) {
        try { translations.deleteTranslation(language, NAMESPACE, key); }
        catch (RuntimeException notDeleted) { log.warn("Workspace text {} ({}) not removed: {}", key, language, notDeleted.getMessage()); }
    }
}
