package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** Page permissions combined with application visibility, permission management and tenant scope. */
class PageAccessApplicationAndTenantTest extends PageAccessFixture {

    @Test
    @DisplayName("A page of an application the user may not see is out of reach - VIEW included")
    void pageOfAHiddenApplication() {
        // The whole point of the restriction: a hidden tile is worthless while
        // /appbuilder/{id}/view and the layout endpoint still hand out the page
        // to whoever types the address.
        application(5L, "TREASURER");
        page = pageInApplication(PAGE_ID, null, 5L);

        AppBuilderPageAccessService blocked = service(user("clerk", Set.of("USER"), Set.of()));
        for (Permission p : Permission.values()) {
            assertFalse(blocked.can(PAGE_ID, p), p + " must not be granted on a hidden application");
        }
        assertThrows(AccessDeniedException.class, () -> blocked.require(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("Whoever holds the role of the application reaches its pages")
    void pageOfAVisibleApplication() {
        application(5L, "TREASURER");
        page = pageInApplication(PAGE_ID, null, 5L);

        assertTrue(service(user("treasurer", Set.of("USER", "TREASURER"), Set.of())).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("An unrestricted application changes nothing about the page rules")
    void pageOfAnOpenApplication() {
        application(5L);
        page = pageInApplication(PAGE_ID, null, 5L);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.EDIT));

        AppBuilderPageAccessService svc = service(user("clerk", Set.of("USER"), Set.of()));
        assertTrue(svc.can(PAGE_ID, Permission.VIEW), "no entries -> open, as before");
        assertFalse(svc.can(PAGE_ID, Permission.EDIT), "the page's own permission still decides");
    }

    @Test
    @DisplayName("ADMIN and the owner keep their way in even into a hidden application")
    void adminAndOwnerAreNotLockedOut() {
        // Otherwise restricting an application would take the author's own page
        // away from them, and nobody but a role holder could ever put it right.
        application(5L, "TREASURER");
        page = pageInApplication(PAGE_ID, "author", 5L);

        assertTrue(service(user("boss", Set.of("ADMIN"), Set.of())).can(PAGE_ID, Permission.VIEW));
        assertTrue(service(user("author", Set.of("USER"), Set.of())).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("filterViewable drops the pages of applications the user may not see")
    void filterViewableRespectsTheApplication() {
        application(5L, "TREASURER");
        application(6L);
        AppBuilderPage hidden = pageInApplication(1L, null, 5L);
        AppBuilderPage open = pageInApplication(2L, null, 6L);
        AppBuilderPage loose = pageWithId(3L, null); // belongs to no application

        List<Long> visible = service(user("clerk", Set.of("USER"), Set.of()))
                .filterViewable(List.of(hidden, open, loose))
                .stream().map(AppBuilderPage::getId).collect(Collectors.toList());

        assertEquals(List.of(2L, 3L), visible);
    }

    @Test
    @DisplayName("Only an ADMIN or the owner may maintain the permissions")
    void canManagePermissions() {
        page = page("author");
        assertTrue(service(user("author", Set.of("USER"), Set.of())).canManagePermissions(PAGE_ID));
        assertTrue(service(user("boss", Set.of("ADMIN"), Set.of())).canManagePermissions(PAGE_ID));
        assertFalse(service(user("foreign", Set.of("USER"), Set.of())).canManagePermissions(PAGE_ID));
    }

    @Test
    @DisplayName("A tenant user (held to some tenants) only views: no edit, publish, delete or permissions - not even as owner or with an entry")
    void tenantUserOnlyViews() {
        page = page("tenantuser");
        for (Permission p : Permission.values()) {
            permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "REVIEWER", p));
        }
        User u = user("tenantuser", Set.of("USER", "REVIEWER"), Set.of());
        var scoped = new AppBuilderPageAccessService(pageRepo(), permRepo(), userRepo(u),
                new ApplicationAccessService(applicationRepo()), tenants(true));
        assertTrue(scoped.can(PAGE_ID, Permission.VIEW));
        for (Permission p : new Permission[]{Permission.EDIT, Permission.PUBLISH, Permission.DELETE}) {
            assertFalse(scoped.can(PAGE_ID, p), "tenant user must not " + p);
        }
        assertFalse(scoped.canManagePermissions(PAGE_ID));
        assertEquals(Boolean.FALSE, scoped.myRights(PAGE_ID).get("canEdit"));

        var host = new AppBuilderPageAccessService(pageRepo(), permRepo(), userRepo(u),
                new ApplicationAccessService(applicationRepo()), tenants(false));
        assertTrue(host.can(PAGE_ID, Permission.EDIT), "a host user with the entry keeps editing");
        user("boss", Set.of("ADMIN"), Set.of());
        assertTrue(new AppBuilderPageAccessService(pageRepo(), permRepo(), userRepo(null),
                new ApplicationAccessService(applicationRepo()), tenants(true)).can(PAGE_ID, Permission.EDIT), "ADMIN edits");
    }
}
