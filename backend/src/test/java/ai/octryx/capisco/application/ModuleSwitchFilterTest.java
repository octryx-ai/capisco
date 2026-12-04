package ai.octryx.capisco.application;

import ai.octryx.capisco.application.model.Application;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/** The module off switch in the API filter: switched off closes every owned path, for everyone. */
class ModuleSwitchFilterTest extends ModuleFilterFixture {

    @Test
    @DisplayName("A switched-off module answers 404 - and to an ADMIN as well")
    void switchedOffIsClosedEvenForAdmin() throws Exception {
        // The point of the switch. A role restriction cannot do this: an ADMIN
        // is exempt from it by design, so it can never mean "out of operation".
        signIn("boss", "ADMIN");
        MockHttpServletResponse response = call("/api/alpha/servers", switchedOff());

        assertEquals(404, response.getStatus(),
                "not 403: nothing is missing a permission here, the module is not running");
    }

    @Test
    @DisplayName("Switched off closes the machine-facing paths too")
    void switchedOffClosesMachinePaths() throws Exception {
        // These are deliberately outside the permission rule, because a rule
        // engine pulling its data has no tile to see. That is exactly why the
        // switch has to be asked before it: otherwise switching a module off
        // would leave running systems served.
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/rest/v1/revisions");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        machineFilter(switchedOff()).doFilter(request, response, chain);

        assertEquals(404, response.getStatus());
        assertNull(chain.getRequest(), "nothing behind the filter may have seen this request");
    }

    @Test
    @DisplayName("A running module keeps serving its machine paths without a login")
    void switchedOnLeavesMachinePathsAlone() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/rest/v1/revisions");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        machineFilter(unrestricted()).doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
        assertNotNull(chain.getRequest());
    }

    @Test
    @DisplayName("Switched off, the UI bundle is gone as well")
    void switchedOffHidesTheBundle() throws Exception {
        // Without this the front end could still be told to mount a module the
        // installation has switched off - the bundle is served from the JAR as
        // a static resource and asks nobody.
        signIn("boss", "ADMIN");
        MockHttpServletResponse response = call("/module-ui/alpha/bundle.js", switchedOff());

        assertEquals(404, response.getStatus());
    }

    @Test
    @DisplayName("An application with no module behind it is untouched by the switch")
    void applicationsBuiltHereAreUntouched() throws Exception {
        // `moduleEnabled` is only meaningful where a module JAR answers. An
        // application built in this product IS its pages; there is nothing to
        // switch off.
        signIn("clerk", "USER");
        Application own = app(1L, null, Set.of());
        own.setModuleEnabled(false);

        assertEquals(200, call("/api/alpha/servers", repository(own)).getStatus());
    }
}
