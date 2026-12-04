package ai.octryx.capisco.application;

import ai.octryx.capisco.application.controller.ModuleController;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ApplicationService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The visibility rule on the ways in: tile list, module list and hidden application ids. */
class ApplicationEntryPointsTest extends ApplicationVisibilityFixture {

    @Test
    @DisplayName("The tile list of a user holds only the applications they may see")
    void tileListIsFiltered() {
        ApplicationRepository repo = repository(
                app(1L, "Open", null, Set.of()),
                app(2L, "Invoices", null, Set.of("TREASURER")));
        ApplicationService service = applicationService(repo);

        assertEquals(List.of("Open"), names(service.getApplicationsForRoles(Set.of("USER"))));
        assertEquals(List.of("Open", "Invoices"), names(service.getApplicationsForRoles(Set.of("USER", "TREASURER"))));
    }

    @Test
    @DisplayName("An inactive application is on nobody's start page")
    void inactiveHasNoTile() {
        Application retired = app(3L, "Retired", null, Set.of());
        retired.setActive(false);
        ApplicationService service = applicationService(repository(app(1L, "Open", null, Set.of()), retired));

        assertEquals(List.of("Open"), names(service.getApplicationsForRoles(Set.of("USER"))));
    }

    @Test
    @DisplayName("The module list names only modules whose application the user may see")
    void moduleListIsFiltered() {
        // This list IS the mount contract: the front end takes an unknown path,
        // looks for a module whose startPath matches and loads its UI bundle. A
        // module named here is a module that opens by typing its address.
        ApplicationRepository repo = repository(
                app(1L, "Open Module", OPEN_TO_ALL, Set.of()),
                app(2L, "Restricted Module", RESTRICTED, Set.of("TREASURER")));
        ModuleController controller = moduleController(repo);

        signIn("clerk", "USER");
        assertEquals(List.of(OPEN_TO_ALL), moduleIds(controller),
                "the restricted module must not even be offered for mounting");

        signIn("treasurer", "USER", "TREASURER");
        assertEquals(List.of(OPEN_TO_ALL, RESTRICTED), moduleIds(controller));
    }

    @Test
    @DisplayName("A module without a registered application stays reachable")
    void moduleWithoutApplication() {
        // The counter-check to the filter above: it hides what is restricted,
        // not everything it cannot find. A module JAR whose application row is
        // missing (deleted, or not yet registered) must not lock its own users
        // out with no way back.
        ModuleController controller = moduleController(repository(app(1L, "Something else", null, Set.of())));

        signIn("clerk", "USER");
        assertEquals(List.of(OPEN_TO_ALL, RESTRICTED), moduleIds(controller));
    }

    @Test
    @DisplayName("hiddenApplicationIds names exactly the applications that are out of reach")
    void hiddenIds() {
        ApplicationAccessService access = access(
                app(1L, "Open", null, Set.of()),
                app(2L, "Invoices", null, Set.of("TREASURER")),
                app(3L, "Audit", null, Set.of("AUDITOR")));

        signIn("clerk", "USER");
        assertEquals(Set.of(2L, 3L), access.hiddenApplicationIds());

        signIn("auditor", "USER", "AUDITOR");
        assertEquals(Set.of(2L), access.hiddenApplicationIds());
    }

    @Test
    @DisplayName("canSeeApplication: no id and an unknown id restrict nothing")
    void unknownApplicationDoesNotRestrict() {
        ApplicationAccessService access = access(app(1L, "Open", null, Set.of()));
        signIn("clerk", "USER");

        assertTrue(access.canSeeApplication(null), "content without an application is not restricted");
        assertTrue(access.canSeeApplication(999L), "a deleted application must not lock its former content away");
    }
}
