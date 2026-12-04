package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.service.ContentLanguages;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * The reading side of the help: which page fits where the user is, the
 * search, and a page by its address. Only published content leaves here,
 * and only the sections the reader's roles allow ({@link HelpRoleSections}).
 */
@Service
public class HelpService {

    static final int MAX_SEARCH_HITS = 50;
    private static final int SNIPPET_LENGTH = 160;

    private final HelpPageRepository pages;
    private final HelpPageContentRepository contents;
    private final HelpPageAssignmentRepository assignments;
    private final HelpAssetRepository assets;
    private final HelpTargetAccess targets;
    private final ContentLanguages languages;
    private final HelpTranslations translations;

    public HelpService(HelpPageRepository pages,
                       HelpPageContentRepository contents,
                       HelpPageAssignmentRepository assignments,
                       HelpAssetRepository assets,
                       HelpTargetAccess targets,
                       ContentLanguages languages,
                       HelpTranslations translations) {
        this.pages = pages;
        this.contents = contents;
        this.assignments = assignments;
        this.assets = assets;
        this.targets = targets;
        this.languages = languages;
        this.translations = translations;
    }

    /**
     * The targets to look at, most specific first: the page, then the menu
     * item, then the application. Missing ids are left out.
     */
    public static List<HelpApi.Assignment> searchOrder(Long pageId, Long menuItemId, Long applicationId) {
        List<HelpApi.Assignment> order = new ArrayList<>();
        if (pageId != null) order.add(new HelpApi.Assignment(HelpTargetType.PAGE, pageId));
        if (menuItemId != null) order.add(new HelpApi.Assignment(HelpTargetType.MENU_ITEM, menuItemId));
        if (applicationId != null) order.add(new HelpApi.Assignment(HelpTargetType.APPLICATION, applicationId));
        return order;
    }

    /**
     * The published page for where the user is: PAGE before MENU_ITEM before APPLICATION before the general help. A
     * target the user may not see is skipped.
     */
    @Transactional(readOnly = true)
    public Optional<HelpApi.ResolvedPage> resolve(Long pageId, Long menuItemId, Long applicationId,
                                                  String lang, String acceptLanguage) {
        if (applicationId == null && pageId != null) applicationId = targets.applicationOf(HelpTargetType.PAGE, pageId);
        if (applicationId == null && menuItemId != null) applicationId = targets.applicationOf(HelpTargetType.MENU_ITEM, menuItemId);
        ContentLanguages.Choice choice = languages.choose(lang, acceptLanguage);

        for (HelpApi.Assignment step : searchOrder(pageId, menuItemId, applicationId)) {
            Optional<HelpPageAssignment> assignment = assignments.findByTargetTypeAndTargetId(step.targetType(), step.targetId());
            if (assignment.isEmpty()) continue;
            if (!targets.canSee(step.targetType(), step.targetId())) continue;
            Optional<HelpApi.ResolvedPage> found = pages.findById(assignment.get().getPageId())
                    .flatMap(page -> published(page, choice, step.targetType().name()));
            if (found.isPresent()) return found;
        }
        for (HelpPage page : pages.findByDefaultPageTrue()) {
            Optional<HelpApi.ResolvedPage> found = published(page, choice, "DEFAULT");
            if (found.isPresent()) return found;
        }
        return Optional.empty();
    }

    /** A published page by slug or uuid, if the user may see it. */
    @Transactional(readOnly = true)
    public HelpApi.ResolvedPage bySlugOrUuid(String slugOrUuid, String lang, String acceptLanguage) {
        HelpPage page = pages.findByUuid(slugOrUuid).or(() -> pages.findBySlug(slugOrUuid))
                .orElseThrow(() -> HelpException.notFound("Help page"));
        if (!isVisible(page, assignments.findByPageId(page.getId()))) throw HelpException.notFound("Help page");
        return published(page, languages.choose(lang, acceptLanguage), null)
                .orElseThrow(() -> HelpException.notFound("Help page"));
    }

    /** Search over title and text of the published pages; an empty query lists them all. */
    @Transactional(readOnly = true)
    public List<HelpApi.SearchHit> search(String q, String lang, String acceptLanguage) {
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        ContentLanguages.Choice choice = languages.choose(lang, acceptLanguage);
        List<HelpPage> published = pages.findByPublishedRevisionIsNotNull();
        if (published.isEmpty()) return List.of();
        List<Long> ids = published.stream().map(HelpPage::getId).toList();
        Map<Long, Map<String, HelpPageContent>> contentByPage = publishedContents(contents.findByPageIdIn(ids));
        Map<Long, List<HelpPageAssignment>> assignmentsByPage = new HashMap<>();
        for (HelpPageAssignment a : assignments.findByPageIdIn(ids)) {
            assignmentsByPage.computeIfAbsent(a.getPageId(), id -> new ArrayList<>()).add(a);
        }

        Set<String> roles = HelpRoleSections.currentRoles();
        List<HelpApi.SearchHit> hits = new ArrayList<>();
        for (HelpPage page : published) {
            if (!isVisible(page, assignmentsByPage.getOrDefault(page.getId(), List.of()))) continue;
            Version version = version(page, contentByPage.getOrDefault(page.getId(), Map.of()), choice);
            if (version == null) continue;
            String title = version.title();
            // Text of a section for other roles neither matches nor shows up in the snippet.
            String text = HelpHtmlSanitizer.plainText(HelpRoleSections.forReader(version.html(), roles));
            int inText = text.toLowerCase(Locale.ROOT).indexOf(query);
            boolean inTitle = title.toLowerCase(Locale.ROOT).contains(query);
            if (!query.isEmpty() && !inTitle && inText < 0) continue;
            hits.add(new HelpApi.SearchHit(page.getUuid(), page.getSlug(), title, snippet(text, query.isEmpty() ? -1 : inText)));
        }
        hits.sort(Comparator.comparing(HelpApi.SearchHit::title, String.CASE_INSENSITIVE_ORDER));
        return hits.size() > MAX_SEARCH_HITS ? hits.subList(0, MAX_SEARCH_HITS) : hits;
    }

    @Transactional(readOnly = true)
    public HelpAsset asset(String uuid) {
        return assets.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Image"));
    }

    // ------------------------------------------------------------------ Helpers

    /**
     * The general help and a page without assignments are for everybody;
     * otherwise the user has to see at least one of the things it explains.
     */
    boolean isVisible(HelpPage page, List<HelpPageAssignment> pageAssignments) {
        if (page.isDefaultPage() || pageAssignments.isEmpty()) return true;
        for (HelpPageAssignment a : pageAssignments) {
            if (targets.canSee(a.getTargetType(), a.getTargetId())) return true;
        }
        return false;
    }

    private Optional<HelpApi.ResolvedPage> published(HelpPage page, ContentLanguages.Choice choice, String matchedBy) {
        if (page.getPublishedRevision() == null) return Optional.empty();
        Version version = version(page, publishedContents(contents.findByPageId(page.getId())).getOrDefault(page.getId(), Map.of()), choice);
        if (version == null) return Optional.empty();
        return Optional.of(new HelpApi.ResolvedPage(page.getUuid(), page.getSlug(), version.title(),
                HelpRoleSections.forReader(version.html(), HelpRoleSections.currentRoles()),
                version.language(), version.fallback(), matchedBy));
    }

    /** What a reader gets of a page: title, whole HTML (before the role cut), its language, and whether it is not all theirs. */
    record Version(String title, String html, String language, boolean fallback) {}

    /**
     * The published page in the reader's language. Help is written in English; another language is the English page
     * with the texts translated in the language management put in - a text not translated yet stays English (fallback).
     */
    private Version version(HelpPage page, Map<String, HelpPageContent> byLanguage, ContentLanguages.Choice choice) {
        HelpPageContent english = byLanguage.get(TranslationStatus.SOURCE_LANGUAGE);
        String wanted = choice.requested();
        if (english != null && !TranslationStatus.SOURCE_LANGUAGE.equals(wanted)) {
            HelpTexts.Assembled assembled = translations.forReader(page.getSlug(), english.readerTitle(), english.getPublishedHtml(), wanted);
            HelpPageContent legacy = byLanguage.get(wanted);
            if (assembled.translated() > 0 || legacy == null) {
                return new Version(assembled.title(), assembled.html(), assembled.translated() > 0 ? wanted : TranslationStatus.SOURCE_LANGUAGE,
                        !assembled.complete());
            }
            return new Version(legacy.readerTitle(), legacy.getPublishedHtml(), wanted, false);
        }
        var picked = ContentLanguages.pick(byLanguage, choice);
        if (picked == null) return null;
        return new Version(picked.value().readerTitle(), picked.value().getPublishedHtml(), picked.language(), picked.fallback());
    }

    private static Map<Long, Map<String, HelpPageContent>> publishedContents(List<HelpPageContent> list) {
        Map<Long, Map<String, HelpPageContent>> out = new HashMap<>();
        for (HelpPageContent c : list) {
            if (c.isPublished()) out.computeIfAbsent(c.getPageId(), id -> new LinkedHashMap<>()).put(c.getLanguageCode(), c);
        }
        return out;
    }

    /** About 160 characters of text, around the hit if there is one. */
    static String snippet(String text, int hitAt) {
        if (text.length() <= SNIPPET_LENGTH) return text;
        int start = hitAt < 0 ? 0 : Math.max(0, hitAt - 50);
        int end = Math.min(text.length(), start + SNIPPET_LENGTH);
        return (start > 0 ? "…" : "") + text.substring(start, end).trim() + (end < text.length() ? "…" : "");
    }
}
