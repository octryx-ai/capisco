package ai.octryx.capisco.application;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Who sees an application, held separately for every way in: tile, menu, pages and the module UI bundle.
 * Applications, roles and module are invented.
 */
class ApplicationVisibilityTest extends ApplicationVisibilityFixture {

    @Test
    @DisplayName("Without role entries an application is visible to everyone")
    void withoutEntriesEverybodySees() {
        ApplicationAccessService access = access();

        assertTrue(access.isVisible(app(1L, "Open", null, Set.of()), Set.of("USER")));
        assertTrue(access.isVisible(app(1L, "Open", null, Set.of()), Set.of()),
                "not even a user without any role is shut out by an unrestricted application");
    }

    @Test
    @DisplayName("With role entries only the holder of one of them sees it")
    void roleDecides() {
        ApplicationAccessService access = access();
        Application restricted = app(2L, "Invoices", null, Set.of("TREASURER", "AUDITOR"));

        assertTrue(access.isVisible(restricted, Set.of("AUDITOR")));
        assertTrue(access.isVisible(restricted, Set.of("USER", "TREASURER")));
        assertFalse(access.isVisible(restricted, Set.of("USER")));
        assertFalse(access.isVisible(restricted, Set.of()));
    }

    @Test
    @DisplayName("The role comparison ignores the ROLE_ prefix and the case - on both sides")
    void roleNormalisation() {
        ApplicationAccessService access = access();

        assertTrue(access.isVisible(app(3L, "A", null, Set.of("role_treasurer")), Set.of("ROLE_TREASURER")));
        assertTrue(access.isVisible(app(3L, "A", null, Set.of("Treasurer")), Set.of("treasurer")));
    }

    @Test
    @DisplayName("An ADMIN sees an application whose role they do not hold")
    void adminIsNeverShutOut() {
        // The same answer the page permissions give (rule 1 there). Both levels agree, so an administrator who
        // restricts an application keeps its pages and its tile.
        ApplicationAccessService access = access();
        Application restricted = app(2L, "Invoices", null, Set.of("TREASURER"));

        assertTrue(access.isVisible(restricted, Set.of("ADMIN")));
        assertTrue(access.isVisible(restricted, Set.of("ROLE_admin")),
                "the prefix and the case must not decide who is an administrator");
        assertFalse(access.isVisible(restricted, Set.of("ADMINISTRATOR")),
                "a role that merely starts the same way is not the administrator");
    }

    @Test
    @DisplayName("The way back stays open: a restricted application keeps its tile for an ADMIN")
    void adminKeepsTheTileAndTheModule() {
        // The recovery path. Only an ADMIN may restrict an application at all,
        // and the screen that undoes it is theirs alone - but a rule that takes
        // the tile away from the one person who can put it back is a trap, and
        // a role typed with a spelling mistake is enough to spring it.
        ApplicationRepository repo = repository(
                app(1L, "Open Module", OPEN_TO_ALL, Set.of()),
                app(2L, "Restricted Module", RESTRICTED, Set.of("INVESTIGTOR")));

        assertEquals(List.of("Open Module", "Restricted Module"),
                names(applicationService(repo).getApplicationsForRoles(Set.of("ADMIN"))));

        signIn("root", "ADMIN");
        assertEquals(List.of(OPEN_TO_ALL, RESTRICTED), moduleIds(moduleController(repo)),
                "an administrator reaches the module behind the tile as well");
        assertEquals(Set.of(), new ApplicationAccessService(repo).hiddenApplicationIds(),
                "nothing is out of reach for an administrator");
    }

    @Test
    @DisplayName("The exemption is the administrator's alone, not every role's")
    void nobodyElseIsExempt() {
        // The counter-check: if this passed for a plain user, the rule would no
        // longer restrict anything at all.
        ApplicationRepository repo = repository(app(2L, "Invoices", null, Set.of("TREASURER")));

        assertEquals(List.of(), names(applicationService(repo).getApplicationsForRoles(Set.of("USER"))));
        assertEquals(List.of("Invoices"),
                names(applicationService(repo).getApplicationsForRoles(Set.of("TREASURER"))));
    }

    @Test
    @DisplayName("Deactivating is not restricting: it takes the tile away, not the permission")
    void inactiveIsNotARestriction() {
        // Otherwise someone tidies up the start page and takes the pages of the
        // application down with it - for everybody, without a single role entry
        // anywhere to explain why.
        Application hidden = app(4L, "Retired", null, Set.of());
        hidden.setActive(false);

        assertTrue(access().isVisible(hidden, Set.of("USER")));
    }
}
