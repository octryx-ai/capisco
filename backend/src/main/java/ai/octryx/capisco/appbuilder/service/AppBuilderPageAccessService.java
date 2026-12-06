package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import ai.octryx.capisco.tenant.TenantContextService;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Page permissions in order: ADMIN, owner, application visibility, open when no entry exists, then role or group
 * match; tenant-scoped users only ever view. Roles come from the JWT, groups from the database.
 */
@Service
public class AppBuilderPageAccessService {

    private static final Logger log = LoggerFactory.getLogger(AppBuilderPageAccessService.class);
    private static final String ADMIN_ROLE = "ADMIN";

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPagePermissionRepository permRepo;
    private final UserRepository userRepo;
    private final ApplicationAccessService applicationAccess;
    /** null only in unit tests that wire the service by hand. */
    private final TenantContextService tenants;

    /** For unit tests that do not care about tenant reach (no caller is treated as a tenant user). */
    public AppBuilderPageAccessService(AppBuilderPageRepository pageRepo,
                                       AppBuilderPagePermissionRepository permRepo,
                                       UserRepository userRepo,
                                       ApplicationAccessService applicationAccess) {
        this(pageRepo, permRepo, userRepo, applicationAccess, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AppBuilderPageAccessService(AppBuilderPageRepository pageRepo,
                                       AppBuilderPagePermissionRepository permRepo,
                                       UserRepository userRepo,
                                       ApplicationAccessService applicationAccess,
                                       TenantContextService tenants) {
        this.pageRepo = pageRepo;
        this.permRepo = permRepo;
        this.userRepo = userRepo;
        this.applicationAccess = applicationAccess;
        this.tenants = tenants;
    }

    /** A tenant user: held to a subset of the tenants. Such callers only view pages. */
    private boolean viewOnly() {
        return tenants != null && !isAdmin() && tenants.restrictedCaller();
    }

    // ------------------------------------------------------------------ Queries

    @Transactional(readOnly = true)
    public boolean can(Long pageId, Permission permission) {
        if (pageId == null) return false;
        Optional<AppBuilderPage> page = pageRepo.findById(pageId);
        if (page.isEmpty()) return false;
        return can(page.get(), permission, permRepo.findByPageId(pageId));
    }

    /**
     * Check a fresh registered recipient without changing SecurityContext or
     * inheriting the assigning administrator's roles/groups. Same page rules
     * and application policy as can(...); this method executes no page/query.
     */
    @Transactional(readOnly = true)
    public boolean canForUser(Long pageId, Permission permission, User subject) {
        if (pageId == null || permission == null || subject == null || !subject.isActive()
                || subject.getUsername() == null) return false;
        var found = pageRepo.findById(pageId);
        if (found.isEmpty()) return false;
        var page = found.get();
        var roles = new HashSet<String>();
        if (subject.getRoles() != null) subject.getRoles().forEach(role -> {
            String normalized = AppBuilderPagePermission.normalizeRole(role);
            if (normalized != null && !normalized.isBlank()) roles.add(normalized);
        });
        var groups = subject.getGroups() == null ? Set.<Group>of() : subject.getGroups();
        // Login/JWT authorities come from direct registered roles. A group's
        // role is not a login authority; groups match only GROUP page entries.
        if (roles.contains(ADMIN_ROLE)) return true;
        if (page.getOwner() != null && subject.getUsername().equalsIgnoreCase(page.getOwner())) return true;
        if (!applicationAccess.canSeeApplication(page.getApplicationId(), roles)) return false;
        Set<Long> groupIds = groups.stream().map(Group::getId).filter(java.util.Objects::nonNull).collect(Collectors.toSet());
        return matchesPermission(permRepo.findByPageId(pageId), permission, roles, groupIds);
    }

    /**
     * Throws AccessDeniedException (-> HTTP 403) when the permission is missing.
     * If the page does not exist, nothing is thrown - the caller should then
     * return its normal 404 (a missing page is not a permission problem).
     */
    @Transactional(readOnly = true)
    public void require(Long pageId, Permission permission) {
        if (pageId == null || pageRepo.findById(pageId).isEmpty()) return;
        if (!can(pageId, permission)) {
            log.info("Access denied: user '{}' has no {} permission on page {}",
                    currentUsername(), permission, pageId);
            throw new AccessDeniedException("No " + permission + " permission for page " + pageId);
        }
    }

    /**
     * Filters a page list down to the visible pages. Loads the permissions of
     * all pages in one go (no N+1).
     */
    @Transactional(readOnly = true)
    public List<AppBuilderPage> filterViewable(List<AppBuilderPage> pages) {
        return filterPermitted(pages, Permission.VIEW);
    }

    /**
     * Filters a page list down to the pages the caller holds {@code permission} on - the same decision as
     * {@link #can(Long, Permission)}, with the permissions of all pages loaded in one go. A tenant user gets no page
     * for anything but VIEW.
     */
    @Transactional(readOnly = true)
    public List<AppBuilderPage> filterPermitted(List<AppBuilderPage> pages, Permission permission) {
        if (pages == null || pages.isEmpty()) return List.of();
        if (isAdmin()) return pages;

        List<Long> ids = pages.stream().map(AppBuilderPage::getId).filter(java.util.Objects::nonNull).toList();
        Map<Long, List<AppBuilderPagePermission>> byPage = permRepo.findByPageIdIn(ids).stream()
                .collect(Collectors.groupingBy(AppBuilderPagePermission::getPageId));
        // Once for the whole list, not once per page - see hiddenApplicationIds().
        Set<Long> hiddenApplications = applicationAccess.hiddenApplicationIds();

        return pages.stream()
                .filter(p -> can(p, permission, byPage.getOrDefault(p.getId(), List.of()), hiddenApplications))
                .toList();
    }

    /**
     * Permissions of the current user on a page - for the UI (buttons enabled or disabled).
     */
    @Transactional(readOnly = true)
    public Map<String, Object> myRights(Long pageId) {
        Map<String, Object> out = new LinkedHashMap<>();
        Optional<AppBuilderPage> page = pageRepo.findById(pageId);
        List<AppBuilderPagePermission> perms = page.isPresent() ? permRepo.findByPageId(pageId) : List.of();
        out.put("pageId", pageId);
        out.put("owner", page.map(AppBuilderPage::getOwner).orElse(null));
        out.put("isOwner", page.isPresent() && isOwner(page.get()));
        out.put("isAdmin", isAdmin());
        for (Permission p : Permission.values()) {
            out.put("can" + p.name().charAt(0) + p.name().substring(1).toLowerCase(),
                    page.isPresent() && can(page.get(), p, perms));
        }
        return out;
    }

    /** May the user change the permissions of the page? Only ADMIN or the owner. */
    @Transactional(readOnly = true)
    public boolean canManagePermissions(Long pageId) {
        if (isAdmin()) return true;
        if (viewOnly()) return false;
        return pageRepo.findById(pageId).map(this::isOwner).orElse(false);
    }

    // ------------------------------------------------------------------ Core

    private boolean can(AppBuilderPage page, Permission permission, List<AppBuilderPagePermission> pagePerms) {
        return can(page, permission, pagePerms, null);
    }

    /**
     * @param hiddenApplications ids of the applications the user may not see,
     *        already read by the caller. {@code null} = ask for this page alone.
     */
    private boolean can(AppBuilderPage page, Permission permission,
                        List<AppBuilderPagePermission> pagePerms, Set<Long> hiddenApplications) {
        if (isAdmin()) return true;
        if (permission != Permission.VIEW && viewOnly()) return false;
        if (isOwner(page)) return true;
        if (buildsInWorkspaceOf(page)) return true;

        // The application the page belongs to gates every permission, not just
        // VIEW: whoever may not open the room may not rearrange it either. The
        // owner keeps their own page (checked above) so that nobody loses what
        // they built when an application is restricted around them.
        if (page.getApplicationId() != null) {
            boolean hidden = hiddenApplications != null
                    ? hiddenApplications.contains(page.getApplicationId())
                    : !applicationAccess.canSeeApplication(page.getApplicationId());
            if (hidden) return false;
        }

        // Without an entry VIEW stays open, while EDIT / PUBLISH / DELETE are closed; open editing would let anyone
        // register SQL. Builders get an explicit entry.
        if (pagePerms.stream().noneMatch(p -> p.getPermission() == permission)) return permission == Permission.VIEW;
        return matchesPermission(pagePerms, permission, currentRoles(), currentGroupIds());
    }

    private static boolean matchesPermission(List<AppBuilderPagePermission> pagePerms, Permission permission,
                                             Set<String> roles, Set<Long> groupIds) {
        List<AppBuilderPagePermission> relevant = pagePerms.stream()
                .filter(p -> p.getPermission() == permission).toList();
        if (relevant.isEmpty()) return permission == Permission.VIEW;
        for (AppBuilderPagePermission p : relevant) {
            if (p.getSubjectType() == AppBuilderPagePermission.SubjectType.ROLE
                    && p.getRoleName() != null && roles.contains(p.getRoleName())) return true;
            if (p.getSubjectType() == AppBuilderPagePermission.SubjectType.GROUP
                    && p.getGroupId() != null && groupIds.contains(p.getGroupId())) return true;
        }
        return false;
    }

    /** Workspace builders; absent only in unit tests that wire the service by hand. */
    private ai.octryx.capisco.workspace.ownership.WorkspaceAccess workspaceAccess;
    private ai.octryx.capisco.workspace.ownership.WorkspaceOwnership ownership;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setWorkspaceRules(ai.octryx.capisco.workspace.ownership.WorkspaceAccess workspaceAccess,
                                  ai.octryx.capisco.workspace.ownership.WorkspaceOwnership ownership) {
        this.workspaceAccess = workspaceAccess;
        this.ownership = ownership;
    }

    /** A builder has every right on the pages of the workspaces they build in. */
    private boolean buildsInWorkspaceOf(AppBuilderPage page) {
        if (workspaceAccess == null || ownership == null || page.getApplicationId() == null
                || !workspaceAccess.isBuilder()) return false;
        Long workspace = ownership.workspaceOfApplication(page.getApplicationId());
        return workspace != null && workspaceAccess.builderWorkspaces().contains(workspace);
    }

    private boolean isOwner(AppBuilderPage page) {
        String user = currentUsername();
        return user != null && page.getOwner() != null && user.equalsIgnoreCase(page.getOwner());
    }

    // ------------------------------------------------------------------ Context

    public boolean isAdmin() {
        return currentRoles().contains(ADMIN_ROLE);
    }

    public String currentUsername() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return auth.getName();
    }

    /** Roles of the user, normalised (without the ROLE_ prefix, upper case). */
    public Set<String> currentRoles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities() == null) return Collections.emptySet();
        Collection<? extends GrantedAuthority> authorities = auth.getAuthorities();
        Set<String> out = new HashSet<>();
        for (GrantedAuthority a : authorities) {
            String r = AppBuilderPagePermission.normalizeRole(a.getAuthority());
            if (r != null && !r.isBlank()) out.add(r);
        }
        return out;
    }

    /**
     * Group ids of the user, read eagerly with the groups. Self-invocation bypasses the transactional proxy, so lazy
     * loading would fail.
     */
    @Transactional(readOnly = true)
    public Set<Long> currentGroupIds() {
        String username = currentUsername();
        if (username == null) return Collections.emptySet();
        Optional<User> user = userRepo.findWithGroupsByUsername(username);
        if (user.isEmpty() || user.get().getGroups() == null) return Collections.emptySet();
        Set<Long> ids = new HashSet<>();
        for (Group g : user.get().getGroups()) {
            if (g != null && g.getId() != null) ids.add(g.getId());
        }
        return ids;
    }
}
