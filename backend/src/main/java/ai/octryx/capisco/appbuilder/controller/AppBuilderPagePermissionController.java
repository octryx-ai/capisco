package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderMenuSyncService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Page permissions: maintained by ADMIN or the page owner, readable by anyone who may see the page. The UI needs them
 * to enable edit and publish.
 */
@RestController
@RequestMapping("/api/appbuilder/v2/pages/{pageId}/permissions")
public class AppBuilderPagePermissionController {

    private static final Logger log = LoggerFactory.getLogger(AppBuilderPagePermissionController.class);

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPagePermissionRepository permRepo;
    private final AppBuilderPageAccessService access;
    private final AppBuilderMenuSyncService menuSync;

    public AppBuilderPagePermissionController(AppBuilderPageRepository pageRepo,
                                              AppBuilderPagePermissionRepository permRepo,
                                              AppBuilderPageAccessService access,
                                              AppBuilderMenuSyncService menuSync) {
        this.pageRepo = pageRepo;
        this.permRepo = permRepo;
        this.access = access;
        this.menuSync = menuSync;
    }

    /** Permissions of the page including the owner. */
    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> get(@PathVariable Long pageId) {
        AppBuilderPage page = pageRepo.findById(pageId).orElse(null);
        if (page == null) return ResponseEntity.notFound().build();
        access.require(pageId, Permission.VIEW);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pageId", pageId);
        out.put("owner", page.getOwner());
        out.put("canManage", access.canManagePermissions(pageId));
        out.put("entries", permRepo.findByPageId(pageId).stream().map(this::toMap).toList());
        return ResponseEntity.ok(out);
    }

    /** Own permissions on the page - for the route guard and button states. */
    @GetMapping("/mine")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> mine(@PathVariable Long pageId) {
        if (pageRepo.findById(pageId).isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(access.myRights(pageId));
    }

    /**
     * Replace the permissions completely. Body:
     * {
     *   "owner": "admin",
     *   "entries": [
     *     {"subjectType":"ROLE","roleName":"ADMIN","permission":"EDIT"},
     *     {"subjectType":"GROUP","groupId":3,"permission":"VIEW"}
     *   ]
     * }
     */
    @PutMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @Transactional
    public ResponseEntity<?> replace(@PathVariable Long pageId, @RequestBody Map<String, Object> body) {
        AppBuilderPage page = pageRepo.findById(pageId).orElse(null);
        if (page == null) return ResponseEntity.notFound().build();
        if (!access.canManagePermissions(pageId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Only ADMIN or the owner may change the permissions of this page"));
        }

        List<AppBuilderPagePermission> parsed = new ArrayList<>();
        Object rawEntries = body.get("entries");
        if (rawEntries instanceof List<?> list) {
            for (Object o : list) {
                if (!(o instanceof Map<?, ?> m)) continue;
                String permission = str(m.get("permission"));
                String subjectType = str(m.get("subjectType"));
                if (permission == null || subjectType == null) continue;

                Permission perm;
                AppBuilderPagePermission.SubjectType type;
                try {
                    perm = Permission.valueOf(permission.trim().toUpperCase());
                    type = AppBuilderPagePermission.SubjectType.valueOf(subjectType.trim().toUpperCase());
                } catch (IllegalArgumentException ex) {
                    return ResponseEntity.badRequest()
                            .body(Map.of("error", "Unknown permission or subject: " + subjectType + "/" + permission));
                }

                if (type == AppBuilderPagePermission.SubjectType.ROLE) {
                    String role = str(m.get("roleName"));
                    if (role == null || role.isBlank()) {
                        return ResponseEntity.badRequest().body(Map.of("error", "roleName is missing for subjectType ROLE"));
                    }
                    parsed.add(AppBuilderPagePermission.forRole(pageId, role, perm));
                } else {
                    Long groupId = asLong(m.get("groupId"));
                    if (groupId == null) {
                        return ResponseEntity.badRequest().body(Map.of("error", "groupId is missing for subjectType GROUP"));
                    }
                    parsed.add(AppBuilderPagePermission.forGroup(pageId, groupId, perm));
                }
            }
        }

        // Collapse duplicate entries (unique constraint), keep the order
        Map<String, AppBuilderPagePermission> unique = new LinkedHashMap<>();
        for (AppBuilderPagePermission p : parsed) {
            String key = p.getSubjectType() + "|" + p.getRoleName() + "|" + p.getGroupId() + "|" + p.getPermission();
            unique.putIfAbsent(key, p);
        }

        permRepo.deleteByPageId(pageId);
        permRepo.flush();
        List<AppBuilderPagePermission> saved = permRepo.saveAll(unique.values());

        if (body.containsKey("owner")) {
            String owner = str(body.get("owner"));
            page.setOwner(owner != null && !owner.isBlank() ? owner.trim() : null);
            pageRepo.save(page);
        }

        log.info("Permissions for page {} replaced: {} entries, owner '{}' (by '{}')",
                pageId, saved.size(), page.getOwner(), access.currentUsername());

        // Adapt menu visibility to the new VIEW permissions
        menuSync.syncMenuRolesForPage(pageId);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pageId", pageId);
        out.put("owner", page.getOwner());
        out.put("entries", saved.stream().map(this::toMap).toList());
        return ResponseEntity.ok(out);
    }

    private Map<String, Object> toMap(AppBuilderPagePermission p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("subjectType", p.getSubjectType() != null ? p.getSubjectType().name() : null);
        m.put("roleName", p.getRoleName());
        m.put("groupId", p.getGroupId());
        m.put("permission", p.getPermission() != null ? p.getPermission().name() : null);
        return m;
    }

    private static String str(Object o) {
        return o != null ? String.valueOf(o) : null;
    }

    private static Long asLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(String.valueOf(o).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
