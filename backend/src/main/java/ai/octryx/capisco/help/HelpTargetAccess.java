package ai.octryx.capisco.help;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Everything the help needs to know about the things it explains:
 * applications, App Builder pages and menu items. Asks the existing access
 * services - the help never decides visibility on its own.
 */
@Component
public class HelpTargetAccess {

    private final ApplicationAccessService applicationAccess;
    private final AppBuilderPageAccessService pageAccess;
    private final ApplicationRepository applications;
    private final AppBuilderPageRepository pages;
    private final MenuItemRepository menuItems;

    public HelpTargetAccess(ApplicationAccessService applicationAccess,
                            AppBuilderPageAccessService pageAccess,
                            ApplicationRepository applications,
                            AppBuilderPageRepository pages,
                            MenuItemRepository menuItems) {
        this.applicationAccess = applicationAccess;
        this.pageAccess = pageAccess;
        this.applications = applications;
        this.pages = pages;
        this.menuItems = menuItems;
    }

    /** May the current user see this target? A target that does not exist: no. */
    @Transactional(readOnly = true)
    public boolean canSee(HelpTargetType type, Long id) {
        if (id == null) return false;
        return switch (type) {
            case PAGE -> pageAccess.can(id, Permission.VIEW);
            case APPLICATION -> applications.existsById(id) && applicationAccess.canSeeApplication(id);
            case MENU_ITEM -> menuItems.findById(id).map(this::canSeeMenuItem).orElse(false);
        };
    }

    @Transactional(readOnly = true)
    public boolean exists(HelpTargetType type, Long id) {
        if (id == null) return false;
        return switch (type) {
            case PAGE -> pages.existsById(id);
            case APPLICATION -> applications.existsById(id);
            case MENU_ITEM -> menuItems.existsById(id);
        };
    }

    /** The application a page or menu item belongs to (null if none). */
    @Transactional(readOnly = true)
    public Long applicationOf(HelpTargetType type, Long id) {
        if (id == null) return null;
        return switch (type) {
            case PAGE -> pages.findById(id).map(AppBuilderPage::getApplicationId).orElse(null);
            case MENU_ITEM -> menuItems.findById(id).map(MenuItem::getApplicationId).orElse(null);
            case APPLICATION -> id;
        };
    }

    /** What an administrator can attach a help page to. */
    @Transactional(readOnly = true)
    public HelpApi.Targets targets() {
        List<HelpApi.ApplicationTarget> apps = new ArrayList<>();
        for (Application app : applications.findAllByOrderBySortOrderAscNameAsc()) {
            apps.add(new HelpApi.ApplicationTarget(app.getId(), app.getName()));
        }
        List<HelpApi.PageTarget> pageTargets = new ArrayList<>();
        for (AppBuilderPage page : pages.findAll()) {
            String name = page.getName() != null && !page.getName().isBlank() ? page.getName()
                    : page.getSlug() != null ? page.getSlug() : "#" + page.getId();
            pageTargets.add(new HelpApi.PageTarget(page.getId(), name, page.getApplicationId()));
        }
        pageTargets.sort(Comparator.comparing(HelpApi.PageTarget::name, String.CASE_INSENSITIVE_ORDER));
        List<HelpApi.MenuItemTarget> items = new ArrayList<>();
        for (MenuItem item : menuItems.findByTypeOrderByPositionAsc("item")) {
            items.add(new HelpApi.MenuItemTarget(item.getId(), item.getTitle(), item.getApplicationId()));
        }
        return new HelpApi.Targets(apps, pageTargets, items);
    }

    /** Same rule as the menu itself: no roles = everyone, else one of them; ADMIN always. */
    private boolean canSeeMenuItem(MenuItem item) {
        Set<String> held = applicationAccess.currentRoles();
        boolean roleOk = held.contains("ADMIN") || item.getRoles() == null || item.getRoles().isEmpty()
                || item.getRoles().stream().anyMatch(role -> held.contains(normalizeRole(role)));
        return roleOk && applicationAccess.canSeeApplication(item.getApplicationId());
    }

    private static String normalizeRole(String role) {
        String r = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }
}
