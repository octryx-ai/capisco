package ai.octryx.capisco.help;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.service.ContentLanguages;
import ai.octryx.capisco.i18n.sync.LanguageSyncService;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/**
 * Writing help pages: the English draft, assignments, publishing, images. Readers only ever see what {@link #publish}
 * copied over.
 */
@Service
public class HelpAdminService {

    private final HelpPageRepository pages;
    private final HelpPageContentRepository contents;
    private final HelpPageAssignmentRepository assignments;
    private final HelpAssetRepository assets;
    private final HelpTargetAccess targets;
    private final ContentLanguages languages;
    private final TenantContextService currentUser;
    private final AuditTrailService audit;
    private final HelpTranslations translations;
    private final HelpPageStore store;
    private final Clock clock;

    @Autowired
    public HelpAdminService(HelpPageRepository pages,
                            HelpPageContentRepository contents,
                            HelpPageAssignmentRepository assignments,
                            HelpAssetRepository assets,
                            HelpTargetAccess targets,
                            ContentLanguages languages,
                            TenantContextService currentUser,
                            AuditTrailService audit,
                            HelpTranslations translations) {
        this(pages, contents, assignments, assets, targets, languages, currentUser, audit, translations, Clock.systemUTC());
    }

    /** With a settable clock for tests. */
    HelpAdminService(HelpPageRepository pages,
                     HelpPageContentRepository contents,
                     HelpPageAssignmentRepository assignments,
                     HelpAssetRepository assets,
                     HelpTargetAccess targets,
                     ContentLanguages languages,
                     TenantContextService currentUser,
                     AuditTrailService audit,
                     HelpTranslations translations,
                     Clock clock) {
        this.pages = pages;
        this.contents = contents;
        this.assignments = assignments;
        this.assets = assets;
        this.targets = targets;
        this.languages = languages;
        this.currentUser = currentUser;
        this.audit = audit;
        this.translations = translations;
        this.clock = clock;
        this.store = new HelpPageStore(pages, contents, assignments, currentUser);
    }

    @Transactional(readOnly = true)
    public List<HelpApi.PageSummary> list() {
        List<HelpPage> all = pages.findAllByOrderBySlugAsc();
        if (all.isEmpty()) return List.of();
        List<Long> ids = all.stream().map(HelpPage::getId).toList();
        Map<Long, Map<String, HelpPageContent>> contentByPage = new HashMap<>();
        for (HelpPageContent c : contents.findByPageIdIn(ids)) {
            contentByPage.computeIfAbsent(c.getPageId(), id -> new LinkedHashMap<>()).put(c.getLanguageCode(), c);
        }
        Map<Long, List<HelpApi.Assignment>> assignmentsByPage = new HashMap<>();
        for (HelpPageAssignment a : assignments.findByPageIdIn(ids)) {
            assignmentsByPage.computeIfAbsent(a.getPageId(), id -> new ArrayList<>()).add(new HelpApi.Assignment(a.getTargetType(), a.getTargetId()));
        }
        ContentLanguages.Languages active = languages.current();
        Map<Long, Map<String, HelpApi.TextCounts>> counts = translations.countsOfAll(active.activeCodes());
        List<HelpApi.PageSummary> out = new ArrayList<>();
        for (HelpPage page : all) {
            Map<String, HelpPageContent> byLang = contentByPage.getOrDefault(page.getId(), Map.of());
            HelpPageContent main = byLang.containsKey(active.defaultCode()) ? byLang.get(active.defaultCode())
                    : byLang.values().stream().findFirst().orElse(null);
            out.add(new HelpApi.PageSummary(page.getUuid(), page.getSlug(), page.isDefaultPage(),
                    main == null ? page.getSlug() : main.getTitle(), page.getPublishedRevision() != null,
                    page.getPublishedRevision(), page.getRevision(), assignmentsByPage.getOrDefault(page.getId(), List.of()),
                    HelpLanguageStatus.of(byLang, active, counts.getOrDefault(page.getId(), Map.of())), page.getUpdatedAt(), page.getUpdatedBy()));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public HelpApi.PageView get(String uuid) {
        return store.view(pages.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page")));
    }

    @Transactional(readOnly = true)
    public Map<String, HelpApi.LanguageStatus> translationStatus(String uuid) {
        HelpPage page = pages.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        ContentLanguages.Languages active = languages.current();
        return HelpLanguageStatus.of(store.contentsByLanguage(page.getId()), active, translations.counts(page.getId(), active.activeCodes()));
    }

    /** Translates the published English texts of a page (POST /translate); see {@link HelpTranslations#translate}. */
    public LanguageSyncService.Job translate(String uuid, HelpApi.TranslateRequest request) {
        HelpPage page = pages.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        ContentLanguages.Languages active = languages.current();
        List<String> wanted = request == null || request.languages() == null || request.languages().isEmpty()
                ? HelpLanguageStatus.targets(active) : request.languages();
        List<String> unknown = ContentLanguages.unknownCodes(new LinkedHashSet<>(wanted), active);
        if (!unknown.isEmpty()) throw HelpException.invalid("Unknown or inactive language: " + String.join(", ", unknown));
        List<String> targetsWanted = wanted.stream().filter(l -> !TranslationStatus.SOURCE_LANGUAGE.equals(l)).toList();
        if (targetsWanted.isEmpty()) throw HelpException.invalid("English is the source - choose a language to translate into");
        try {
            LanguageSyncService.Job job = translations.translate(page, targetsWanted, request != null && Boolean.TRUE.equals(request.force()));
            audit.record("TRANSLATE", "HELP_PAGE", uuid, "Translation of help page " + page.getSlug() + " into " + String.join(", ", targetsWanted));
            return job;
        } catch (IllegalStateException noTranslator) {
            throw new HelpException(org.springframework.http.HttpStatus.CONFLICT, "TRANSLATOR_UNAVAILABLE", "No machine translator is configured", null);
        }
    }

    public LanguageSyncService.Job translationJob(String uuid) {
        HelpPage page = pages.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        return translations.job(page.getUuid());
    }

    /** A language as readers would get it once the current English draft is published (texts not yet translated stay English). */
    @Transactional(readOnly = true)
    public HelpApi.Preview preview(String uuid, String language) {
        HelpPage page = pages.findByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        ContentLanguages.Languages active = languages.current();
        if (!active.isActive(language)) throw HelpException.invalid("Unknown or inactive language: " + language);
        HelpPageContent en = store.contentsByLanguage(page.getId()).get(TranslationStatus.SOURCE_LANGUAGE);
        if (en == null) throw HelpException.invalid("The page has no English text yet");
        HelpTexts.Assembled a = translations.forReader(page.getSlug(), en.getTitle(), en.getDraftHtml(), language);
        return new HelpApi.Preview(language, a.title(), a.html(), a.translated(), a.total());
    }

    @Transactional
    public HelpApi.PageView create(HelpApi.PageRequest request) {
        ContentLanguages.Languages active = languages.current();
        Map<String, HelpPageRequests.CleanContent> clean = HelpPageRequests.validate(request, active);
        if (!clean.containsKey(active.defaultCode())) {
            throw HelpException.invalid("A title in the default language (" + active.defaultCode() + ") is required");
        }
        checkTargetsExist(request.assignments());
        if (pages.findBySlug(request.slug()).isPresent()) throw HelpException.conflict("SLUG_TAKEN", "Slug already in use");
        HelpPage page = new HelpPage();
        page.setSlug(request.slug());
        page.setDefaultPage(Boolean.TRUE.equals(request.isDefault()));
        page.setCreatedBy(currentUser.getCurrentUsername());
        page = pages.saveAndFlush(page);
        Instant now = clock.instant();
        store.saveContents(page, clean, now);
        store.saveAssignments(page, request.assignments());
        if (page.isDefaultPage()) clearOtherDefaults(page, now);
        audit.record("CREATE", "HELP_PAGE", page.getUuid(), "Created help page " + page.getSlug());
        return store.view(page);
    }

    @Transactional
    public HelpApi.PageView update(String uuid, HelpApi.PageRequest request) {
        ContentLanguages.Languages active = languages.current();
        Map<String, HelpPageRequests.CleanContent> clean = HelpPageRequests.validate(request, active);
        if (request.revision() == null) throw HelpException.invalid("revision is required");
        HelpPage page = pages.lockByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        if (page.getRevision() != request.revision()) throw HelpException.staleRevision(page.getRevision());
        Map<String, HelpPageContent> stored = store.contentsByLanguage(page.getId());
        if (!clean.containsKey(active.defaultCode()) && !stored.containsKey(active.defaultCode())) {
            throw HelpException.invalid("A title in the default language (" + active.defaultCode() + ") is required");
        }
        checkTargetsExist(request.assignments());
        if (!page.getSlug().equals(request.slug()) && pages.findBySlug(request.slug()).isPresent()) {
            throw HelpException.conflict("SLUG_TAKEN", "Slug already in use");
        }
        Instant now = clock.instant();
        boolean renamed = !page.getSlug().equals(request.slug());
        page.setSlug(request.slug());
        page.setDefaultPage(Boolean.TRUE.equals(request.isDefault()));
        touch(page, now);
        pages.saveAndFlush(page);
        HelpPageContent publishedEnglish = stored.get(TranslationStatus.SOURCE_LANGUAGE);
        if (renamed && publishedEnglish != null && publishedEnglish.isPublished()) {
            // The keys carry the address: the published texts and their translations move to the new one at once.
            translations.register(page, publishedEnglish.getPublishedTitle(), publishedEnglish.getPublishedHtml(),
                    publishedEnglish.getPublishedTitle(), publishedEnglish.getPublishedHtml());
        }
        store.saveContents(page, clean, now);
        store.saveAssignments(page, request.assignments());
        if (page.isDefaultPage()) clearOtherDefaults(page, now);
        audit.record("UPDATE", "HELP_PAGE", uuid, "Saved draft of help page " + page.getSlug() + " (revision " + page.getRevision() + ")");
        return store.view(page);
    }

    /** Every language with a draft goes live as it is now. */
    @Transactional
    public HelpApi.PageView publish(String uuid) {
        HelpPage page = pages.lockByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        Instant now = clock.instant();
        String username = currentUser.getCurrentUsername();
        List<String> published = new ArrayList<>();
        HelpPageContent english = null;
        String oldTitle = null, oldHtml = null;
        for (HelpPageContent c : contents.findByPageId(page.getId())) {
            if (!c.hasDraft()) continue;
            if (TranslationStatus.SOURCE_LANGUAGE.equals(c.getLanguageCode())) {
                english = c;
                oldTitle = c.getPublishedTitle();
                oldHtml = c.getPublishedHtml();
            }
            c.setPublishedTitle(c.getTitle());
            c.setPublishedJson(c.getDraftJson());
            c.setPublishedHtml(c.getDraftHtml());
            c.setPublishedAt(now);
            c.setPublishedBy(username);
            c.setRevision(c.getRevision() + 1);
            c.setUpdatedAt(now);
            c.setUpdatedBy(username);
            contents.save(c);
            published.add(c.getLanguageCode());
        }
        if (published.isEmpty()) throw HelpException.invalid("Nothing to publish - no language has a draft");
        // The page revision itself stays: publishing is not an edit, an open editor must not get a 409.
        page.setPublishedRevision(page.getRevision());
        pages.saveAndFlush(page);
        if (english != null) {
            // The English page is the source of every other language: its texts go to the language management,
            // and the other languages follow in the background (missing texts and those whose English changed).
            translations.register(page, oldTitle, oldHtml, english.getPublishedTitle(), english.getPublishedHtml());
            translations.translateAfterCommit(page, HelpLanguageStatus.targets(languages.current()));
        }
        audit.record("PUBLISH", "HELP_PAGE", uuid, "Published help page " + page.getSlug() + " in " + String.join(", ", published));
        return store.view(page);
    }

    @Transactional
    public void delete(String uuid) {
        HelpPage page = pages.lockByUuid(uuid).orElseThrow(() -> HelpException.notFound("Help page"));
        translations.unregister(page);
        assets.deleteByPageId(page.getId());
        assignments.deleteByPageId(page.getId());
        contents.deleteByPageId(page.getId());
        pages.delete(page);
        audit.record("DELETE", "HELP_PAGE", uuid, "Deleted help page " + page.getSlug());
    }

    @Transactional
    public HelpApi.UploadedAsset upload(String pageUuid, byte[] bytes, String claimedType) {
        HelpPage page = pages.findByUuid(pageUuid).orElseThrow(() -> HelpException.notFound("Help page"));
        String type = HelpAssets.check(bytes, claimedType);
        HelpAsset asset = new HelpAsset();
        asset.setPageId(page.getId());
        asset.setContentType(type);
        asset.setBytes(bytes);
        asset.setSizeBytes(bytes.length);
        asset.setSha256(sha256(bytes));
        asset.setCreatedBy(currentUser.getCurrentUsername());
        asset = assets.saveAndFlush(asset);
        audit.record("UPLOAD", "HELP_ASSET", asset.getUuid(), "Image for help page " + page.getSlug() + " (" + bytes.length + " bytes)");
        return new HelpApi.UploadedAsset(asset.getUuid(), "/api/help/assets/" + asset.getUuid(), type, bytes.length);
    }

    @Transactional(readOnly = true)
    public HelpApi.Targets targets() {
        return targets.targets();
    }

    private void checkTargetsExist(List<HelpApi.Assignment> wanted) {
        if (wanted == null) return;
        for (HelpApi.Assignment a : wanted) {
            if (!targets.exists(a.targetType(), a.targetId())) throw HelpException.invalid("Unknown " + a.targetType() + " " + a.targetId());
        }
    }

    /** Only one general help: whoever sets it takes it from the others. */
    private void clearOtherDefaults(HelpPage page, Instant now) {
        for (HelpPage other : pages.findByDefaultPageTrue()) {
            if (other.getId().equals(page.getId())) continue;
            other.setDefaultPage(false);
            touch(other, now);
            pages.save(other);
        }
    }

    private void touch(HelpPage page, Instant now) {
        page.setRevision(page.getRevision() + 1);
        page.setUpdatedAt(now);
        page.setUpdatedBy(currentUser.getCurrentUsername());
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
