package ai.octryx.capisco.mcp.tool;

import ai.octryx.capisco.i18n.controller.I18nController;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

import java.util.Map;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** Language management: English is the source; texts register themselves on save; other languages are translated. */
@Configuration
public class LanguageTools {

    private final I18nController i18n;
    private final LanguageRepository languages;

    public LanguageTools(@Lazy I18nController i18n, LanguageRepository languages) {
        this.i18n = i18n;
        this.languages = languages;
    }

    @Bean McpTool languageStatus() {
        return read("language_status", "Language status", "Per active language: texts in total, missing, outdated (English changed), "
                        + "machine and manual translations.",
                schema(props()),
                a -> languages.findAll().stream().filter(l -> l.isActive()).map(l -> (Object) i18n.stats(l.getLanguageCode())).toList());
    }

    @Bean McpTool listTranslations() {
        return read("list_translations", "Find translations", "Translation entries of one language. Keys show where a text comes "
                        + "from: page.<page>.<widget>.<setting>, list.<list>.<code>.display|text, field.<column>. filter: all, "
                        + "missing, outdated, machine, manual, manualOutdated; q searches key and text.",
                schema(props("language", str("Language code, e.g. de"), "filter", enumOf("Which entries", "all", "missing", "outdated",
                                "machine", "manual", "manualOutdated"), "q", str("Search text"), "page", num("Page (from 0)"),
                        "size", num("Entries per page, at most 200")), "language"),
                a -> i18n.list(text(a, "language"), a.path("filter").asText("all"), a.path("q").asText(""), a.path("page").asInt(0),
                        a.path("size").asInt(50)));
    }

    @Bean McpTool setTranslation() {
        return change("set_translation", "Correct a translation", "Sets one translation by hand. It becomes 'manual' and is never "
                        + "overwritten by a synchronisation (it shows as outdated when the English text changes).",
                schema(props("language", str("Language code"), "key", str("Translation key"), "value", str("The text")),
                        "language", "key", "value"),
                a -> body(i18n.update(text(a, "language"), text(a, "key"), Map.of("value", text(a, "value")))));
    }

    @Bean McpTool upsertGlossary() {
        return change("upsert_glossary", "Glossary term", "A term the machine translation must keep or translate in a fixed way "
                        + "(e.g. product names, domain terms). Applies to future translations.",
                schema(props("term", str("English term"), "language", str("Language code"), "translation", str("Fixed translation "
                        + "(the term itself to keep it untranslated)"), "note", str("Optional note")), "term", "language", "translation"),
                a -> body(i18n.saveGlossary(Map.of("term", text(a, "term"), "languageCode", text(a, "language"),
                        "translation", text(a, "translation"), "note", a.path("note").asText("")))));
    }

    @Bean McpTool syncLanguage() {
        return change("sync_language", "Translate missing texts", "Machine-translates the missing and outdated texts of one language. "
                        + "Manual translations stay. Runs in the background; language_status shows the progress.",
                schema(props("language", str("Language code (not en)")), "language"),
                a -> body(i18n.startSync(text(a, "language"))));
    }
}
