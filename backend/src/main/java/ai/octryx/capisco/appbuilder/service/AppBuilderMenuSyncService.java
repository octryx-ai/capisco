package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.AddressSlug;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Copies the VIEW roles of a published page onto its menu entry so it is hidden from users who cannot open it. Groups
 * are adopted only via their AppRole name.
 */
@Service
public class AppBuilderMenuSyncService {

    private static final Logger log = LoggerFactory.getLogger(AppBuilderMenuSyncService.class);
    private static final String ADMIN_ROLE = "ADMIN";

    private final MenuItemRepository menuRepo;
    private final AppBuilderPagePermissionRepository permRepo;
    private final GroupRepository groupRepo;
    private final AppBuilderPageRepository pageRepo;
    private final ApplicationRepository applicationRepo;

    public AppBuilderMenuSyncService(MenuItemRepository menuRepo,
                                     AppBuilderPagePermissionRepository permRepo,
                                     GroupRepository groupRepo,
                                     AppBuilderPageRepository pageRepo,
                                     ApplicationRepository applicationRepo) {
        this.menuRepo = menuRepo;
        this.permRepo = permRepo;
        this.groupRepo = groupRepo;
        this.pageRepo = pageRepo;
        this.applicationRepo = applicationRepo;
    }

    @Transactional
    public void syncMenuRolesForPage(Long pageId) {
        if (pageId == null) return;

        Optional<MenuItem> item = findMenuItemForPage(pageId);
        if (item.isEmpty()) {
            log.debug("No menu entry for page {} - nothing to synchronise", pageId);
            return;
        }

        List<AppBuilderPagePermission> viewPerms =
                permRepo.findByPageIdAndPermission(pageId, Permission.VIEW);

        Set<String> roles = new HashSet<>();
        boolean groupOnlyRestriction = false;

        for (AppBuilderPagePermission p : viewPerms) {
            if (p.getSubjectType() == AppBuilderPagePermission.SubjectType.ROLE) {
                if (p.getRoleName() != null) roles.add(p.getRoleName());
            } else if (p.getGroupId() != null) {
                Optional<Group> g = groupRepo.findById(p.getGroupId());
                String appRole = g.map(Group::getRole)
                        .map(r -> AppBuilderPagePermission.normalizeRole(r.getRoleName()))
                        .orElse(null);
                if (appRole != null && !appRole.isBlank()) {
                    roles.add(appRole);
                } else {
                    groupOnlyRestriction = true;
                }
            }
        }

        MenuItem menu = item.get();
        if (viewPerms.isEmpty()) {
            // VIEW is open -> menu entry visible to everyone
            menu.setRoles(new HashSet<>());
        } else if (roles.isEmpty()) {
            // Only groups without an AppRole -> not expressible in the menu, leave it open
            log.info("Page {}: VIEW restricted only through groups without an AppRole - "
                    + "the menu entry stays visible, page access is protected regardless", pageId);
            menu.setRoles(new HashSet<>());
        } else {
            // Always carry ADMIN along, otherwise administration loses access to the entry
            roles.add(ADMIN_ROLE);
            menu.setRoles(roles);
            if (groupOnlyRestriction) {
                log.info("Page {}: some groups without an AppRole could not be carried into the menu", pageId);
            }
        }

        menuRepo.save(menu);
        log.info("Menu roles for page {} synchronised: {}", pageId, menu.getRoles());
    }

    /**
     * Menu entry pointing at the page: its technical viewer route or its
     * readable address {@code /<application>/<page>} - a menu switched to
     * readable addresses must keep its roles in step as well.
     */
    private Optional<MenuItem> findMenuItemForPage(Long pageId) {
        Set<String> paths = new HashSet<>();
        paths.add("/appbuilder/" + pageId + "/view");
        friendlyPath(pageId).ifPresent(paths::add);
        return menuRepo.findAll().stream()
                .filter(m -> m.getPath() != null && paths.contains(stripTrailingSlash(m.getPath().trim())))
                .findFirst();
    }

    /** The readable address of a page that belongs to an application (as slug.ts builds it). */
    Optional<String> friendlyPath(Long pageId) {
        return pageRepo.findById(pageId)
                .filter(page -> page.getApplicationId() != null)
                .flatMap(page -> applicationRepo.findById(page.getApplicationId())
                        .map(app -> {
                            String appAddress = AddressSlug.of(app);
                            String pageAddress = AddressSlug.clean(
                                    page.getSlug() != null && !page.getSlug().isBlank() ? page.getSlug() : page.getName());
                            return appAddress == null ? null
                                    : "/" + appAddress + "/" + (pageAddress == null ? "page" : pageAddress);
                        }));
    }

    private static String stripTrailingSlash(String path) {
        return path.length() > 1 && path.endsWith("/") ? path.substring(0, path.length() - 1) : path;
    }
}
