package ai.octryx.capisco.reports;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * The App Builder pages as the report module sees them - the same pages, versions and permissions; nothing is
 * copied. Overridable so tests can hand in pages without the App Builder's database.
 */
@Component
public class ReportPages {

    /** A page with the version numbers the report module needs. */
    public record Page(Long id, String name, String slug, String designId, Long applicationId, String owner,
                       Integer activeVersion, Integer draftVersion, String stages,
                       java.time.LocalDateTime publishedAt, String publishedBy) {
    }

    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;
    private final AppBuilderPageAccessService access;
    private ai.octryx.capisco.stage.StageService stageService;

    public ReportPages(AppBuilderPageRepository pages, AppBuilderPageVersionRepository versions,
                       AppBuilderPageAccessService access) {
        this.pages = pages;
        this.versions = versions;
        this.access = access;
    }

    @Autowired(required = false)
    void setStageService(ai.octryx.capisco.stage.StageService stageService) {
        this.stageService = stageService;
    }

    @Transactional(readOnly = true)
    public Optional<Page> page(Long id) {
        return id == null ? Optional.empty() : pages.findById(id).map(ReportPages::of);
    }

    /** All pages the caller may VIEW. */
    @Transactional(readOnly = true)
    public List<Page> viewable() {
        return access.filterViewable(pages.findAll()).stream().map(ReportPages::of).toList();
    }

    /** 403 (AccessDeniedException) when the caller lacks the permission. */
    public void require(Long pageId, Permission permission) {
        access.require(pageId, permission);
    }

    public boolean can(Long pageId, Permission permission) {
        return access.can(pageId, permission);
    }

    /** The layout of a version, null when the version does not exist. */
    @Transactional(readOnly = true)
    public String layout(Long pageId, Integer version) {
        if (version == null) return null;
        AppBuilderPageVersion v = versions.findByPageIdAndVersion(pageId, version);
        return v == null ? null : v.getLayoutJson();
    }

    /** The published layout as the viewer gets it (parts marked for other stages removed). */
    public JsonNode publishedLayout(Page page) {
        String text = layout(page.id(), page.activeVersion());
        if (text == null) return null;
        JsonNode layout = ReportLayout.parse(text);
        return stageService == null ? layout
                : ai.octryx.capisco.stage.LayoutStages.strip(layout, stageService::allows);
    }

    /** The working version: draft, else published. */
    public String workingLayout(Page page) {
        Integer target = page.draftVersion() != null ? page.draftVersion() : page.activeVersion();
        String text = layout(page.id(), target);
        if (text == null) {
            AppBuilderPageVersion latest = versions.findFirstByPageIdOrderByVersionDesc(page.id());
            text = latest == null ? null : latest.getLayoutJson();
        }
        return text;
    }

    public boolean onThisStage(Page page) {
        return stageService == null || stageService.allows(page.stages());
    }

    private static Page of(AppBuilderPage p) {
        return new Page(p.getId(), p.getName(), p.getSlug(), p.getDesignId(), p.getApplicationId(), p.getOwner(),
                p.getActiveVersion(), p.getDraftVersion(), p.getStages(), p.getPublishedAt(), p.getPublishedBy());
    }
}
