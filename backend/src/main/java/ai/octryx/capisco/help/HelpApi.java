package ai.octryx.capisco.help;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * The JSON shapes of the help endpoints, in one place so the frontend
 * contract can be read at a glance.
 */
public final class HelpApi {

    private HelpApi() {
    }

    // ------------------------------------------------------------------ Reader

    /** A published page in one language. matchedBy says which target found it (null when asked by slug). */
    public record ResolvedPage(String uuid, String slug, String title, String html,
                               String language, boolean fallback, String matchedBy) {}

    /** One hit of the help search. */
    public record SearchHit(String uuid, String slug, String title, String snippet) {}

    // ------------------------------------------------------------------ Administration

    public record Assignment(HelpTargetType targetType, Long targetId) {}

    /** One language of the request. draftJson is the editor document as JSON (any shape). */
    public record ContentInput(String title, Object draftJson, String draftHtml) {}

    /** Body of POST and PUT /api/admin/help/pages. revision is only read on PUT. */
    public record PageRequest(String slug, Boolean isDefault, List<Assignment> assignments,
                              Map<String, ContentInput> contents, Long revision) {}

    public record ContentView(String title, Object draftJson, String draftHtml,
                              Object publishedJson, String publishedHtml,
                              Instant publishedAt, String publishedBy, Instant updatedAt) {}

    public record PageView(String uuid, String slug, boolean isDefault, long revision, Long publishedRevision,
                           List<Assignment> assignments, Map<String, ContentView> contents,
                           Instant createdAt, String createdBy, Instant updatedAt, String updatedBy) {}

    /**
     * The texts of a published page in one language of the language management (keys help.&lt;slug&gt;.*): how many
     * there are, how many are translated and by whom, how many are missing, and how many were made from an older
     * English text (outdated: machine, the next synchronisation renews them; manualOutdated: written by a person, never
     * overwritten).
     */
    public record TextCounts(int total, int translated, int machine, int manual, int missing, int outdated, int manualOutdated) {
        public static final TextCounts NONE = new TextCounts(0, 0, 0, 0, 0, 0, 0);
    }

    /**
     * State of one language. English (origin "source") is the only language that is written: draft, published and
     * unpublishedChanges are about its draft.
     */
    public record LanguageStatus(boolean draft, boolean published, boolean stale, boolean unpublishedChanges,
                                 String origin, TextCounts texts) {}

    /** Body of POST /pages/{uuid}/translate: languages (empty = every active one but English), force = renew machine texts too. */
    public record TranslateRequest(List<String> languages, Boolean force) {}

    /** A language of a page as readers would get it, assembled from the English draft and the translations. */
    public record Preview(String language, String title, String html, int translated, int total) {}

    public record PageSummary(String uuid, String slug, boolean isDefault, String title, boolean published,
                              Long publishedRevision, long revision, List<Assignment> assignments,
                              Map<String, LanguageStatus> translationStatus, Instant updatedAt, String updatedBy) {}

    public record UploadedAsset(String uuid, String url, String contentType, long size) {}

    // ------------------------------------------------------------------ Targets to choose from

    public record ApplicationTarget(Long id, String name) {}

    public record PageTarget(Long id, String name, Long applicationId) {}

    public record MenuItemTarget(Long id, String title, Long applicationId) {}

    public record Targets(List<ApplicationTarget> applications, List<PageTarget> pages, List<MenuItemTarget> menuItems) {}
}
