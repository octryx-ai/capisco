package ai.octryx.capisco.application;

import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.security.ModuleApiAccessFilter;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * A module's REST paths follow the restriction of the application in front of it.
 * Modules, applications and roles are invented.
 */
class ModuleApiAccessFilterTest extends ModuleFilterFixture {

    @Test
    @DisplayName("Restricted application: a request to the module's own API is refused")
    void restrictedModuleApiIsRefused() throws Exception {
        signIn("clerk", "USER");
        MockHttpServletResponse response = call("/api/alpha/servers", restrictedTo("TREASURER"));

        assertEquals(403, response.getStatus());
    }

    @Test
    @DisplayName("Whoever holds the role gets through to the module's API")
    void roleHolderPasses() throws Exception {
        signIn("treasurer", "USER", "TREASURER");
        MockHttpServletResponse response = call("/api/alpha/servers", restrictedTo("TREASURER"));

        assertEquals(200, response.getStatus());
    }

    @Test
    @DisplayName("Under a base path (context path) the module's API is guarded all the same")
    void guardedUnderBasePath() throws Exception {
        signIn("clerk", "USER");
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/prefix/api/alpha/servers");
        request.setContextPath("/prefix");
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter(restrictedTo("TREASURER")).doFilter(request, response, new MockFilterChain());
        assertEquals(403, response.getStatus());

        signIn("treasurer", "USER", "TREASURER");
        MockHttpServletRequest allowed = new MockHttpServletRequest("GET", "/prefix/api/alpha/servers");
        allowed.setContextPath("/prefix");
        MockHttpServletResponse ok = new MockHttpServletResponse();
        filter(restrictedTo("TREASURER")).doFilter(allowed, ok, new MockFilterChain());
        assertEquals(200, ok.getStatus());
    }

    @Test
    @DisplayName("An unrestricted application lets everybody through, as before")
    void withoutRestrictionEverybodyPasses() throws Exception {
        signIn("clerk", "USER");

        assertEquals(200, call("/api/alpha/servers", unrestricted()).getStatus());
    }

    @Test
    @DisplayName("Paths outside the declared prefixes are none of this filter's business")
    void foreignPathsAreUntouched() throws Exception {
        signIn("clerk", "USER");

        assertEquals(200, call("/api/users", restrictedTo("TREASURER")).getStatus());
        assertEquals(200, call("/api/alphabet/soup", restrictedTo("TREASURER")).getStatus(),
                "a prefix ends at a segment boundary - /api/alpha must not swallow /api/alphabet");
    }

    @Test
    @DisplayName("Without a login the filter steps aside - that is a 401 elsewhere, not a 403 here")
    void anonymousIsLeftToTheSecurityChain() throws Exception {
        // Answering 403 here would tell an anonymous caller that the path exists
        // and would swallow the honest "you are not logged in".
        MockHttpServletResponse response = call("/api/alpha/servers", restrictedTo("TREASURER"));

        assertEquals(200, response.getStatus(), "the chain continues and decides on its own");
    }

    @Test
    @DisplayName("A CORS preflight is not a data request and is waved through")
    void preflightPasses() throws Exception {
        signIn("clerk", "USER");
        MockHttpServletRequest request = new MockHttpServletRequest("OPTIONS", "/api/alpha/servers");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter(restrictedTo("TREASURER")).doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
        assertNotNull(chain.getRequest(), "the request has to reach the rest of the chain");
    }

    @Test
    @DisplayName("A module that declares no paths is not guarded - and nothing else breaks either")
    void modulesWithoutDeclaredPathsAreUntouched() throws Exception {
        // The opt-in promise of getApiPathPrefixes(): a module JAR that declares no prefixes is left untouched.
        signIn("clerk", "USER");
        ApplicationRepository repo = repository(app(1L, MODULE, Set.of("TREASURER")));
        ModuleApiAccessFilter noPrefixes = new ModuleApiAccessFilter(
                List.of(descriptor(MODULE, List.of())), new ApplicationAccessService(repo),
                new ModuleSwitch(repo));

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/alpha/servers");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        noPrefixes.doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
    }

    @Test
    @DisplayName("The refusal stops the request instead of only marking it")
    void refusalStopsTheChain() throws Exception {
        // A filter that sets a status and calls the chain anyway has refused
        // nothing - the controller runs and the data goes out.
        signIn("clerk", "USER");
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/alpha/servers");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter(restrictedTo("TREASURER")).doFilter(request, response, chain);

        assertEquals(403, response.getStatus());
        assertNull(chain.getRequest(), "nothing behind the filter may have seen this request");
    }
}
