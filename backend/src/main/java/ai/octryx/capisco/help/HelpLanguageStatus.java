package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.service.ContentLanguages;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** The translation state of a help page per active language. */
final class HelpLanguageStatus {

    private HelpLanguageStatus() {
    }

    /**
     * For every active language. English (the source, or the default language where a page has no English) is written
     * here: draft, published, unpublished edits.
     */
    static Map<String, HelpApi.LanguageStatus> of(Map<String, HelpPageContent> byLang, ContentLanguages.Languages active,
                                                                 Map<String, HelpApi.TextCounts> counts) {
        String sourceCode = byLang.containsKey(TranslationStatus.SOURCE_LANGUAGE) || active.isActive(TranslationStatus.SOURCE_LANGUAGE)
                ? TranslationStatus.SOURCE_LANGUAGE : active.defaultCode();
        HelpPageContent main = byLang.get(sourceCode);
        boolean sourcePublished = main != null && main.isPublished();
        Map<String, HelpApi.LanguageStatus> out = new LinkedHashMap<>();
        for (String code : active.activeCodes()) {
            HelpPageContent c = byLang.get(code);
            HelpApi.TextCounts n = counts.getOrDefault(code, HelpApi.TextCounts.NONE);
            boolean draft = c != null && c.hasDraft();
            boolean published = c != null && c.isPublished();
            boolean unpublished = draft && (!published
                    || !Objects.equals(c.getDraftHtml(), c.getPublishedHtml())
                    || !Objects.equals(c.getTitle(), c.getPublishedTitle()));
            if (code.equals(sourceCode)) {
                out.put(code, new HelpApi.LanguageStatus(draft, published, false, unpublished, "source", n));
                continue;
            }
            boolean translated = n.translated() > 0;
            boolean legacyStale = draft && main != null
                    && main.getDraftChangedAt() != null && c.getDraftChangedAt() != null
                    && c.getDraftChangedAt().isBefore(main.getDraftChangedAt());
            String origin = translated ? (n.manual() == 0 ? "machine" : n.machine() == 0 ? "manual" : "mixed")
                    : draft || published ? "legacy" : "missing";
            out.put(code, new HelpApi.LanguageStatus(draft, sourcePublished && translated || published,
                    n.outdated() + n.manualOutdated() > 0 || !translated && legacyStale,
                    !translated && unpublished, origin, n));
        }
        return out;
    }

    /** Every active language except the English source. */
    static List<String> targets(ContentLanguages.Languages active) {
        return active.activeCodes().stream().filter(l -> !TranslationStatus.SOURCE_LANGUAGE.equals(l)).toList();
    }
}
