package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Tenant resolution by header, JWT claim, without request context and by fallback; no Mockito by convention. */
class TenantResolverTest {

    /** JwtTokenProvider fake: returns a configurable tenant claim without real token parsing. */
    private static class FakeJwtTokenProvider extends JwtTokenProvider {
        String tenantClaim;
        boolean throwOnParse;

        @Override
        public String getTenantFromJWT(String token) {
            if (throwOnParse) {
                throw new IllegalStateException("boom");
            }
            return tenantClaim;
        }
    }

    private final FakeJwtTokenProvider jwtProvider = new FakeJwtTokenProvider();

    @BeforeEach
    void setUp() {
        RequestContextHolder.resetRequestAttributes();
        TenantResolver.setJwtTokenProvider(jwtProvider);
    }

    @AfterEach
    void tearDown() {
        RequestContextHolder.resetRequestAttributes();
        TenantResolver.setJwtTokenProvider(null);
    }

    private void bindRequest(MockHttpServletRequest request) {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    @Test
    @DisplayName("Without a request context (scheduler thread) 'default' is returned")
    void noRequestContextFallsBackToDefault() {
        assertEquals("default", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("The X-Tenant-Id header takes precedence")
    void headerWins() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Tenant-Id", "acme");
        bindRequest(request);
        assertEquals("acme", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("The header is trimmed")
    void headerIsTrimmed() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Tenant-Id", "  acme  ");
        bindRequest(request);
        assertEquals("acme", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("An empty header is ignored, falling back to 'default'")
    void blankHeaderIgnored() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Tenant-Id", "   ");
        bindRequest(request);
        assertEquals("default", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("Without a header the JWT claim 'tenant' is used")
    void jwtClaimUsedWhenNoHeader() {
        jwtProvider.tenantClaim = "jwt-tenant";
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer some.jwt.token");
        bindRequest(request);
        assertEquals("jwt-tenant", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("The header beats the JWT claim")
    void headerBeatsJwtClaim() {
        jwtProvider.tenantClaim = "jwt-tenant";
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Tenant-Id", "header-tenant");
        request.addHeader("Authorization", "Bearer some.jwt.token");
        bindRequest(request);
        assertEquals("header-tenant", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("A token without a tenant claim falls back to 'default' (backwards compatibility)")
    void missingClaimFallsBackToDefault() {
        jwtProvider.tenantClaim = null;
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer some.jwt.token");
        bindRequest(request);
        assertEquals("default", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("An error while parsing the token is swallowed, giving 'default'")
    void parseErrorFallsBackToDefault() {
        jwtProvider.throwOnParse = true;
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer broken");
        bindRequest(request);
        assertEquals("default", TenantResolver.resolveTenant());
    }

    @Test
    @DisplayName("No registered JwtTokenProvider is null-safe and gives 'default'")
    void noProviderIsNullSafe() {
        TenantResolver.setJwtTokenProvider(null);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer some.jwt.token");
        bindRequest(request);
        assertEquals("default", TenantResolver.resolveTenant());
    }
}
