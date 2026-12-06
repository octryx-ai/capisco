package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.appbuilder.service.PageLayoutValidator;
import ai.octryx.capisco.appbuilder.service.PageRevisionService;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.AddressSlug;
import ai.octryx.capisco.stage.LayoutStages;
import ai.octryx.capisco.stage.StageService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.appbuilder.service.PageRevisionService.formatVersion;

@RestController
@RequestMapping("/api/appbuilder/v2")
public class AppBuilderPageController {

    private static final Logger log = LoggerFactory.getLogger(AppBuilderPageController.class);

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageVersionRepository verRepo;
    private final AppBuilderPagePermissionRepository permRepo;
    private final AppBuilderPageAccessService access;
    private final ApplicationRepository applicationRepo;
    private final PageRevisionService revisions;
    private StageService stageService;

    @Autowired
    public AppBuilderPageController(AppBuilderPageRepository pageRepo,
                                    AppBuilderPageVersionRepository verRepo,
                                    AppBuilderPagePermissionRepository permRepo,
                                    AppBuilderPageAccessService access,
                                    ApplicationRepository applicationRepo,
                                    PageRevisionService revisions) {
        this.pageRepo = pageRepo;
        this.verRepo = verRepo;
        this.permRepo = permRepo;
        this.access = access;
        this.applicationRepo = applicationRepo;
        this.revisions = revisions;
    }

    /** Workspace rules for pages; optional so plain unit tests can build the controller. */
    private ai.octryx.capisco.appbuilder.service.PageWorkspaceRules workspaceRules;

    @Autowired(required = false)
    void setWorkspaceRules(ai.octryx.capisco.appbuilder.service.PageWorkspaceRules workspaceRules) {
        this.workspaceRules = workspaceRules;
    }

    /** Optional so plain unit tests can build the controller. */
    @Autowired(required = false)
    void setStageService(StageService stageService) {
        this.stageService = stageService;
    }

    @GetMapping("/design/{designId}/pages")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> listPages(@PathVariable String designId) {
        // Only hand out pages the user is allowed to see
        return ResponseEntity.ok(PageEdits.rows(access.filterViewable(pageRepo.findByDesignIdOrderByIdAsc(designId))));
    }

    /** The pages of one application across all designs, which readable addresses resolve against. */
    @GetMapping("/applications/{applicationId}/pages")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> listApplicationPages(@PathVariable Long applicationId) {
        return ResponseEntity.ok(PageEdits.rows(access.filterViewable(pageRepo.findByApplicationIdOrderByIdAsc(applicationId))));
    }

    /**
     * The pages the caller may edit, across all designs - the targets the builder offers for "copy tile to another
     * page". Saving there is checked again (EDIT on the target); a tenant user gets an empty list.
     */
    @GetMapping("/pages/editable")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> listEditablePages() {
        return ResponseEntity.ok(PageEdits.rows(access.filterPermitted(pageRepo.findAll(), Permission.EDIT)));
    }

    /**
     * ADMIN only: the creator becomes OWNER and could run free SQL past tenant separation. Non-admin builders get an
     * explicit EDIT entry instead.
     */
    @PostMapping("/design/{designId}/pages")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> createPage(@PathVariable String designId, @RequestBody Map<String, Object> body) {
        String name = String.valueOf(body.getOrDefault("name", "Page"));
        AppBuilderPage p = new AppBuilderPage();
        p.setDesignId(designId);
        p.setName(name);
        // Optionally assign to an application right away (grouping in the builder)
        Object appId = body.get("applicationId");
        if (appId != null && !String.valueOf(appId).isBlank() && !"null".equals(String.valueOf(appId))) {
            p.setApplicationId(Long.valueOf(String.valueOf(appId)));
        }
        if (workspaceRules != null) workspaceRules.checkCreate(p.getApplicationId());
        // The creator is the owner and may therefore always edit/publish/delete the page
        p.setOwner(access.currentUsername());
        pageRepo.save(p);

        return ResponseEntity.ok(p);
    }

    @PutMapping("/pages/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> renamePage(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        access.require(id, Permission.EDIT);
        return pageRepo.lockById(id)
                .map(p -> {
                    Long before = p.getApplicationId();
                    PageEdits.apply(p, body);
                    if (workspaceRules != null && !java.util.Objects.equals(before, p.getApplicationId())) {
                        var current = revisions.layoutVersion(p, false);
                        workspaceRules.checkMove(p.getApplicationId(), current == null ? null : current.getLayoutJson());
                    }
                    return ResponseEntity.ok(pageRepo.save(p));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/pages/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> deletePage(@PathVariable Long id) {
        access.require(id, Permission.DELETE);
        pageRepo.lockById(id);
        permRepo.deleteByPageId(id);
        pageRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @GetMapping("/pages/{id}/revisions")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> listRevisions(@PathVariable Long id) {
        access.require(id, Permission.VIEW);
        return ResponseEntity.ok(revisions.revisions(id));
    }

    /** The same revisions under the path the page version dialog uses. */
    @GetMapping("/pages/{id}/versions")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> listVersions(@PathVariable Long id) {
        return listRevisions(id);
    }

    /** Current layout: draft, else active, else latest; {@code published=true} serves the active version only. */
    @GetMapping("/pages/{id}/layout")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> getPageLayout(@PathVariable Long id,
                                           @RequestParam(name = "published", required = false, defaultValue = "false") boolean published) {
        log.debug("GET layout for page {} (published={})", id, published);
        access.require(id, Permission.VIEW);
        return pageRepo.findById(id)
                .map(p -> {
                    // A page marked for other stages does not exist here for the viewer.
                    if (published && stageService != null && !stageService.allows(p.getStages())) {
                        return ResponseEntity.status(404).body((Object) Map.of("error", "page.notOnThisStage",
                                "message", "This page is not available on this stage"));
                    }
                    AppBuilderPageVersion ver = revisions.layoutVersion(p, published);
                    String layout = ver != null && ver.getLayoutJson() != null ? ver.getLayoutJson() : "{\"containers\":[]}";
                    if (published && stageService != null) layout = stripOtherStages(id, layout);
                    int version = ver != null && ver.getVersion() != null ? ver.getVersion() : 0;
                    Map<String, Object> resp = new LinkedHashMap<>();
                    resp.put("pageId", id);
                    resp.put("name", p.getName() != null ? p.getName() : ("Page " + id));
                    resp.put("slug", p.getSlug());
                    resp.put("version", version);
                    resp.put("displayVersion", formatVersion(version));
                    resp.put("layoutJson", layout);
                    if (p.getApplicationId() != null) {
                        resp.put("applicationId", p.getApplicationId());
                        applicationRepo.findById(p.getApplicationId()).ifPresent(a -> {
                            resp.put("applicationName", a.getName());
                            resp.put("applicationSlug", AddressSlug.of(a));
                        });
                    }
                    log.debug("Loaded layout for page {} version {} ({} chars)", id, version, layout.length());
                    return ResponseEntity.ok(resp);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    private String stripOtherStages(Long id, String layout) {
        try {
            ObjectMapper json = new ObjectMapper();
            return json.writeValueAsString(LayoutStages.strip(json.readTree(layout), stageService::allows));
        } catch (Exception e) {
            log.warn("Stage markers of page {} could not be applied: {}", id, e.getMessage());
            return layout;
        }
    }

    /** Saves a new draft revision (0.1, 0.2, ...); a stale {@code baseVersion} answers 409. */
    @PostMapping(value = "/pages/{id}/layout", consumes = {"application/json"})
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> savePageLayout(@PathVariable Long id,
                                            @RequestBody String layoutJson,
                                            @RequestParam(value = "author", required = false) String author,
                                            @RequestParam(value = "comment", required = false) String comment,
                                            @RequestParam(value = "lang", required = false) String authorLanguage,
                                            @RequestParam(value = "baseVersion", required = false) Integer baseVersion) {
        log.info("POST save layout for page {} ({} chars), author='{}', comment='{}'", id, layoutJson != null ? layoutJson.length() : 0, author, comment);
        access.require(id, Permission.EDIT);
        List<String> problems = PageLayoutValidator.problems(layoutJson);
        if (!problems.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "page.invalidLayout", "problems", problems));
        }
        List<String> foreign = workspaceRules == null ? List.of() : workspaceRules.layoutProblems(id, layoutJson);
        if (!foreign.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "page.foreignReference", "problems", foreign,
                    "message", workspaceRules.layoutMessage(id, foreign)));
        }
        return pageRepo.lockById(id)
                .<ResponseEntity<?>>map(p -> {
                    int current = revisions.currentVersion(p);
                    if (baseVersion != null && baseVersion != current) {
                        return ResponseEntity.status(409).body(Map.of("error", "page.changed", "currentVersion", current,
                                "message", "The page was changed since you loaded it. Load it again and apply your change to the new version."));
                    }
                    return ResponseEntity.ok(revisions.saveDraft(p, layoutJson, author, comment, authorLanguage));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/pages/{id}/activate/{version}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> activateVersion(@PathVariable Long id, @PathVariable Integer version) {
        access.require(id, Permission.PUBLISH);
        return pageRepo.lockById(id)
                .map(p -> {
                    p.setActiveVersion(version);
                    p.setPublishedAt(LocalDateTime.now());
                    p.setPublishedBy("system");
                    pageRepo.save(p);
                    return ResponseEntity.ok(Map.of("success", true));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /** Publishes the current draft as the next major version (1.0, 2.0, ...). */
    @PostMapping("/pages/{id}/publish")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> publishDraft(@PathVariable Long id,
                                          @RequestParam(value = "author", required = false) String publishAuthor) {
        access.require(id, Permission.PUBLISH);
        return pageRepo.lockById(id)
                .map(p -> {
                    Map<String, Object> resp = revisions.publish(p, publishAuthor);
                    return resp == null
                            ? ResponseEntity.badRequest().body((Object) Map.of("error", "No draft version to publish"))
                            : ResponseEntity.ok((Object) resp);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /** Restores any revision (major.minor) as a new draft. */
    @PostMapping("/pages/{id}/restore/{major}/{minor}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> restoreRevision(@PathVariable Long id,
                                             @PathVariable Integer major,
                                             @PathVariable Integer minor,
                                             @RequestParam(value = "author", required = false) String author) {
        access.require(id, Permission.EDIT);
        AppBuilderPageVersion source = verRepo.findFirstByPageIdAndMajorVersionAndMinorVersionOrderByIdDesc(id, major, minor);
        if (source == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Revision " + major + "." + minor + " not found"));
        }
        return pageRepo.lockById(id)
                .map(p -> ResponseEntity.ok(revisions.restore(p, source, author)))
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/pages/{id}/diff")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> diff(@PathVariable Long id, @RequestParam Integer from, @RequestParam Integer to) {
        access.require(id, Permission.VIEW);
        AppBuilderPageVersion a = verRepo.findByPageIdAndVersion(id, from);
        AppBuilderPageVersion b = verRepo.findByPageIdAndVersion(id, to);
        String left = a != null ? a.getLayoutJson() : "";
        String right = b != null ? b.getLayoutJson() : "";
        return ResponseEntity.ok(Map.of("from", left, "to", right));
    }
}
