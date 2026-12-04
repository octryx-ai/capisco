package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** Decision matrix of the page permissions, run along the production path through the SecurityContext. */
class AppBuilderPageAccessServiceTest extends PageAccessFixture {

    @Test void recipientPageAndApplicationPolicyNeverInheritAssigningAdmin() {
        page=pageInApplication(PAGE_ID,null,123L);application(123L,"SUPERVISOR");
        var operator=user("operator",Set.of("ADMIN"),Set.of());
        var svc=service(operator);
        var recipient=new User();recipient.setUsername("analyst");recipient.setRoles(Set.of("USER"));
        assertTrue(svc.can(PAGE_ID,Permission.VIEW));
        assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setRoles(Set.of("SUPERVISOR"));assertTrue(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        permissions.add(AppBuilderPagePermission.forGroup(PAGE_ID,7L,Permission.VIEW));
        assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        var group=new Group();group.setId(7L);recipient.setGroups(Set.of(group));
        assertTrue(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setGroups(Set.of());assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        assertEquals("operator",SecurityContextHolder.getContext().getAuthentication().getName());
        recipient.setActive(false);assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,null));
        assertFalse(svc.canForUser(999L,Permission.VIEW,operator));
    }

    @Test void aGroupRoleCannotBecomeARecipientLoginRoleOrAdminBypass() {
        page=pageInApplication(PAGE_ID,null,123L);application(123L,"SUPERVISOR");
        var svc=service(user("operator",Set.of("ADMIN"),Set.of()));
        var recipient=new User();recipient.setUsername("analyst");recipient.setRoles(Set.of("USER"));
        var group=new Group();group.setId(7L);
        var role=new ai.octryx.capisco.role.AppRole();role.setRoleName("ADMIN");group.setRole(role);recipient.setGroups(Set.of(group));
        assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        role.setRoleName("SUPERVISOR");assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setRoles(Set.of("SUPERVISOR"));
        permissions.add(AppBuilderPagePermission.forGroup(PAGE_ID,7L,Permission.VIEW));
        assertTrue(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
    }

    @Test void recipientOwnerAndFreshRegisteredAdminKeepExistingPageRules() {
        page=pageInApplication(PAGE_ID,"author",123L);application(123L,"SUPERVISOR");
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID,"SUPERVISOR",Permission.VIEW));
        var operator=user("operator",Set.of("ADMIN"),Set.of());var svc=service(operator);
        var recipient=new User();recipient.setUsername("author");recipient.setRoles(Set.of("USER"));
        assertTrue(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setUsername("other");assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setRoles(Set.of("ROLE_ADMIN"));assertTrue(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
        recipient.setRoles(Set.of("USER"));assertFalse(svc.canForUser(PAGE_ID,Permission.VIEW,recipient));
    }

    @Test
    @DisplayName("An ADMIN may do everything, even when the permissions are restricted to other roles")
    void adminBypass() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.VIEW));
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.EDIT));
        AppBuilderPageAccessService svc = service(user("boss", Set.of("ADMIN"), Set.of()));

        for (Permission p : Permission.values()) {
            assertTrue(svc.can(PAGE_ID, p), "ADMIN has to be allowed to " + p);
        }
    }

    @Test
    @DisplayName("The owner may do everything, even without a matching permission entry")
    void ownerBypass() {
        page = page("author");
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.VIEW));
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.DELETE));
        AppBuilderPageAccessService svc = service(user("author", Set.of("USER"), Set.of()));

        assertTrue(svc.can(PAGE_ID, Permission.VIEW));
        assertTrue(svc.can(PAGE_ID, Permission.DELETE));
        assertTrue(svc.myRights(PAGE_ID).get("isOwner") == Boolean.TRUE);
    }

    @Test
    @DisplayName("Without entries a page is open to view, but not to edit, publish or delete")
    void noEntriesMeansOpenToView() {
        // Open EDIT/PUBLISH let every signed-in user rewrite a page and register any SQL in its name.
        page = page(null);
        AppBuilderPageAccessService svc = service(user("gast", Set.of("USER"), Set.of()));

        assertTrue(svc.can(PAGE_ID, Permission.VIEW), "VIEW has to be open without entries");
        for (Permission p : new Permission[]{Permission.EDIT, Permission.PUBLISH, Permission.DELETE}) {
            assertFalse(svc.can(PAGE_ID, p), p + " has to be closed without entries");
        }
    }

    @Test
    @DisplayName("Role entry: a matching role is allowed, a foreign role is rejected")
    void roleMatch() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.VIEW));

        assertTrue(service(user("a", Set.of("SUPERVISOR"), Set.of())).can(PAGE_ID, Permission.VIEW));
        assertFalse(service(user("b", Set.of("USER"), Set.of())).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("The role comparison ignores the ROLE_ prefix and the case")
    void roleNormalization() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "role_supervisor", Permission.VIEW));

        assertTrue(service(user("a", Set.of("ROLE_SUPERVISOR"), Set.of())).can(PAGE_ID, Permission.VIEW));
        assertTrue(service(user("b", Set.of("Supervisor"), Set.of())).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("Group entry: a matching group is allowed, a foreign group is rejected")
    void groupMatch() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forGroup(PAGE_ID, 7L, Permission.VIEW));

        assertTrue(service(user("a", Set.of("USER"), Set.of(7L))).can(PAGE_ID, Permission.VIEW));
        assertFalse(service(user("b", Set.of("USER"), Set.of(8L))).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("Role OR group is enough")
    void roleOrGroup() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.VIEW));
        permissions.add(AppBuilderPagePermission.forGroup(PAGE_ID, 7L, Permission.VIEW));

        assertTrue(service(user("roleOnly", Set.of("SUPERVISOR"), Set.of(99L))).can(PAGE_ID, Permission.VIEW));
        assertTrue(service(user("nurGruppe", Set.of("USER"), Set.of(7L))).can(PAGE_ID, Permission.VIEW));
        assertFalse(service(user("keins", Set.of("USER"), Set.of(99L))).can(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("Permissions are separate per level: an EDIT entry grants EDIT, not VIEW of a restricted page")
    void permissionsAreIndependent() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.VIEW));
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "USER", Permission.EDIT));
        AppBuilderPageAccessService svc = service(user("gast", Set.of("USER"), Set.of()));

        assertFalse(svc.can(PAGE_ID, Permission.VIEW), "VIEW is restricted");
        assertTrue(svc.can(PAGE_ID, Permission.EDIT), "EDIT is granted by its own entry");
    }

    @Test
    @DisplayName("require() throws AccessDeniedException when the permission is missing")
    void requireThrows() {
        page = page(null);
        permissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "SUPERVISOR", Permission.PUBLISH));
        AppBuilderPageAccessService svc = service(user("gast", Set.of("USER"), Set.of()));

        assertThrows(AccessDeniedException.class, () -> svc.require(PAGE_ID, Permission.PUBLISH));
        assertDoesNotThrow(() -> svc.require(PAGE_ID, Permission.VIEW));
    }

    @Test
    @DisplayName("Unknown page: can() is false, require() does not throw (the caller returns 404)")
    void unknownPage() {
        page = null;
        AppBuilderPageAccessService svc = service(user("gast", Set.of("USER"), Set.of()));

        assertFalse(svc.can(PAGE_ID, Permission.VIEW));
        assertDoesNotThrow(() -> svc.require(PAGE_ID, Permission.VIEW),
                "a missing page is not a permission problem - the controller should answer 404");
    }

    @Test
    @DisplayName("filterViewable returns only the visible pages")
    void filterViewable() {
        page = page(null);
        AppBuilderPage pending = pageWithId(1L, null);
        AppBuilderPage blocked = pageWithId(2L, null);
        AppBuilderPage ownRows = pageWithId(3L, "gast");

        permissions.add(AppBuilderPagePermission.forRole(2L, "SUPERVISOR", Permission.VIEW));
        permissions.add(AppBuilderPagePermission.forRole(3L, "SUPERVISOR", Permission.VIEW));

        AppBuilderPageAccessService svc = service(user("gast", Set.of("USER"), Set.of()));
        List<Long> isVisible = svc.filterViewable(List.of(pending, blocked, ownRows))
                .stream().map(AppBuilderPage::getId).collect(Collectors.toList());

        assertEquals(List.of(1L, 3L), isVisible, "open page + own page (owner), not the locked one");
    }

    @Test
    @DisplayName("filterPermitted(EDIT) offers only pages with an EDIT entry for the caller (or their own) - and none to a tenant user")
    void filterEditable() {
        page = page(null);
        AppBuilderPage open = pageWithId(1L, null);
        AppBuilderPage granted = pageWithId(2L, null);
        AppBuilderPage foreign = pageWithId(3L, null);
        AppBuilderPage own = pageWithId(4L, "builder");
        permissions.add(AppBuilderPagePermission.forRole(2L, "DESIGNER", Permission.EDIT));
        permissions.add(AppBuilderPagePermission.forRole(3L, "SUPERVISOR", Permission.EDIT));

        User u = user("builder", Set.of("USER", "DESIGNER"), Set.of());
        List<AppBuilderPage> all = List.of(open, granted, foreign, own);
        assertEquals(List.of(2L, 4L), service(u).filterPermitted(all, Permission.EDIT).stream().map(AppBuilderPage::getId).toList(),
                "no entry closes EDIT; the entry and ownership open it");

        var scoped = new AppBuilderPageAccessService(pageRepo(), permRepo(), userRepo(u),
                new ApplicationAccessService(applicationRepo()), tenants(true));
        assertEquals(List.of(), scoped.filterPermitted(all, Permission.EDIT), "a tenant user edits nothing");
        assertEquals(4, scoped.filterPermitted(all, Permission.VIEW).size(), "but still views");
    }

    // ------------------------------------------- The application above the page
}
