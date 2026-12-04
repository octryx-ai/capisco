package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Draft and published revisions of a page: drafts are 0.n, published versions n.0 (stored as n*1000). */
@Service
public class PageRevisionService {

    private static final Logger log = LoggerFactory.getLogger(PageRevisionService.class);

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageVersionRepository verRepo;
    private final AppBuilderMenuSyncService menuSync;
    private final AuditTrailService auditTrailService;
    private final TextRegistry textRegistry;

    public PageRevisionService(AppBuilderPageRepository pageRepo, AppBuilderPageVersionRepository verRepo,
                               AppBuilderMenuSyncService menuSync, AuditTrailService auditTrailService,
                               TextRegistry textRegistry) {
        this.pageRepo = pageRepo;
        this.verRepo = verRepo;
        this.menuSync = menuSync;
        this.auditTrailService = auditTrailService;
        this.textRegistry = textRegistry;
    }

    public static String formatVersion(Integer version) {
        if (version == null || version <= 0) return "0.0";
        return version >= 1000 ? (version / 1000) + ".0" : "0." + version;
    }

    public List<Map<String, Object>> revisions(Long pageId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AppBuilderPageVersion v : verRepo.findByPageIdOrderByMajorVersionDescMinorVersionDesc(pageId)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getMajorVersion() + "." + v.getMinorVersion());
            m.put("name", "Version " + v.getDisplayVersion());
            m.put("timestamp", v.getCreatedAt() != null ? v.getCreatedAt().toString() : LocalDateTime.now().toString());
            m.put("author", v.getAuthor() != null ? v.getAuthor() : "Unknown");
            m.put("comment", v.getComment() != null ? v.getComment() : "No description");
            m.put("isPublished", v.getIsPublished());
            m.put("publishedAt", v.getPublishedAt());
            out.add(m);
        }
        return out;
    }

    /** The version a plain GET of the layout returns: draft if any, else active, else the latest, else 0. */
    public int currentVersion(AppBuilderPage p) {
        Integer target = p.getDraftVersion() != null ? p.getDraftVersion() : p.getActiveVersion();
        AppBuilderPageVersion ver = target != null ? verRepo.findByPageIdAndVersion(p.getId(), target) : null;
        if (ver == null) ver = verRepo.findFirstByPageIdOrderByVersionDesc(p.getId());
        return ver != null && ver.getVersion() != null ? ver.getVersion() : 0;
    }

    /** The viewer gets the active version only; the editor the draft, else active, else the latest. */
    public AppBuilderPageVersion layoutVersion(AppBuilderPage p, boolean published) {
        Integer target = published ? p.getActiveVersion()
                : (p.getDraftVersion() != null ? p.getDraftVersion() : p.getActiveVersion());
        AppBuilderPageVersion ver = target != null ? verRepo.findByPageIdAndVersion(p.getId(), target) : null;
        if (ver == null && !published) ver = verRepo.findFirstByPageIdOrderByVersionDesc(p.getId());
        return ver;
    }

    /** Stores a new draft 0.n on a locked page and registers its texts for translation. */
    public Map<String, Object> saveDraft(AppBuilderPage p, String layoutJson, String author, String comment,
                                         String authorLanguage) {
        Long id = p.getId();
        AppBuilderPageVersion v = newDraft(id, layoutJson, author, comment != null ? comment : "");
        p.setDraftVersion(v.getVersion());
        pageRepo.save(p);
        int nextMinor = v.getMinorVersion();
        auditTrailService.record("UPDATE", "APPBUILDER_PAGE", String.valueOf(id),
                "Saved draft layout 0." + nextMinor + " for page '" + p.getName() + "'");
        // A failure to register texts never fails the save.
        try {
            textRegistry.registerPage(id, p.getName(), layoutJson, authorLanguage);
        } catch (RuntimeException notRegistered) {
            log.warn("Texts of page {} not registered: {}", id, notRegistered.getMessage());
        }
        log.info("Saved layout for page {} as draft version 0.{}", id, nextMinor);
        return Map.of("success", true, "version", v.getDisplayVersion(), "majorVersion", 0,
                "minorVersion", nextMinor, "isPublished", false);
    }

    /** Publishes the latest draft of a locked page as the next major version; null when there is no draft. */
    public Map<String, Object> publish(AppBuilderPage p, String publishAuthor) {
        Long id = p.getId();
        // Filter on drafts explicitly: sorting by version would find the published one (major*1000).
        AppBuilderPageVersion latestDraft = verRepo.findByPageIdOrderByMajorVersionDescMinorVersionDesc(id).stream()
                .filter(v -> v.getMajorVersion() != null && v.getMajorVersion() == 0)
                .max(Comparator.comparing(v -> v.getMinorVersion() != null ? v.getMinorVersion() : 0))
                .orElse(null);
        if (latestDraft == null || latestDraft.getIsPublished()) return null;

        Integer nextMajor = verRepo.findMaxPublishedMajorVersion(id);
        nextMajor = (nextMajor != null ? nextMajor : 0) + 1;
        AppBuilderPageVersion published = new AppBuilderPageVersion();
        published.setPageId(id);
        published.setVersion(nextMajor * 1000);
        published.setMajorVersion(nextMajor);
        published.setMinorVersion(0);
        published.setLayoutJson(latestDraft.getLayoutJson());
        published.setAuthor(publishAuthor != null ? publishAuthor : latestDraft.getAuthor());
        published.setComment("Published from draft 0." + latestDraft.getMinorVersion());
        published.setIsPublished(true);
        published.setCreatedAt(LocalDateTime.now());
        published.setPublishedAt(LocalDateTime.now());
        verRepo.save(published);

        p.setActiveVersion(published.getVersion());
        p.setPublishedAt(LocalDateTime.now());
        p.setPublishedBy(publishAuthor != null ? publishAuthor : "system");
        pageRepo.save(p);
        menuSync.syncMenuRolesForPage(id);
        log.info("Published page {} as version {}.0 (from draft 0.{})", id, nextMajor, latestDraft.getMinorVersion());
        return Map.of("success", true, "publishedVersion", nextMajor + ".0", "majorVersion", nextMajor,
                "minorVersion", 0);
    }

    /** Restores any revision as a new draft of a locked page, so history only grows. */
    public Map<String, Object> restore(AppBuilderPage p, AppBuilderPageVersion source, String author) {
        Long id = p.getId();
        AppBuilderPageVersion v = newDraft(id, source.getLayoutJson(), author,
                "Restored from version " + source.getDisplayVersion());
        p.setDraftVersion(v.getVersion());
        pageRepo.save(p);
        auditTrailService.record("RESTORE", "APPBUILDER_PAGE", String.valueOf(id),
                "Restored revision " + source.getDisplayVersion() + " as draft 0." + v.getMinorVersion()
                        + " for page '" + p.getName() + "'");
        return Map.of("success", true, "restoredFrom", source.getDisplayVersion(), "version", "0." + v.getMinorVersion());
    }

    private AppBuilderPageVersion newDraft(Long pageId, String layoutJson, String author, String comment) {
        Integer nextMinor = verRepo.findMaxMinorVersion(pageId, 0);
        nextMinor = (nextMinor != null ? nextMinor : 0) + 1;
        AppBuilderPageVersion v = new AppBuilderPageVersion();
        v.setPageId(pageId);
        v.setVersion(nextMinor);
        v.setMajorVersion(0);
        v.setMinorVersion(nextMinor);
        v.setLayoutJson(layoutJson);
        v.setAuthor(author != null && !author.isBlank() ? author : "system");
        v.setComment(comment);
        v.setIsPublished(false);
        v.setCreatedAt(LocalDateTime.now());
        verRepo.save(v);
        return v;
    }
}
