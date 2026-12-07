package ai.octryx.capisco.security;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.stereotype.Controller;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.filter.OncePerRequestFilter;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * "Nothing at all without a sign-in": runs {@link WebSecurityConfig#authorizeRequests} in a real filter chain for every mapping.
 * The anonymous set must equal the justified list below.
 */
@SpringJUnitWebConfig(PublicEndpointsTest.Chain.class)
class PublicEndpointsTest {

    private static final String BASE = "/capisco";
    private static final String SIGNED_IN = "X-Test-Signed-In";

    /**
     * The justified anonymous controller endpoints: sign-in itself, endpoints with
     * their own credential (runtime client credentials,
     * MCP OAuth - the MCP and runtime ones exist on their own port only).
     */
    private static final Set<String> JUSTIFIED_CONTROLLER_ENDPOINTS = Set.of(
            "POST /api/auth/login",
            "POST /api/auth/trusted-session",
            "GET /api/auth/public/login-options",
            "GET /api/auth/public/providers",
            "POST /api/auth/prepare-oauth-login/{providerId}",
            "GET /oauth2/authorize",
            "GET /.well-known/oauth-protected-resource",
            "GET /.well-known/oauth-protected-resource/**",
            "GET /.well-known/oauth-authorization-server",
            "GET /.well-known/oauth-authorization-server/**",
            "GET /oauth/authorize",
            "POST /oauth/register",
            "POST /oauth/token",
            "POST /oauth/revoke",
            "GET /api/blobs/download");

    @Configuration
    @EnableWebSecurity
    static class Chain {
        @Bean
        SecurityFilterChain chain(HttpSecurity http) throws Exception {
            http.csrf(csrf -> csrf.disable())
                    .cors(cors -> cors.configurationSource(CorsSettings.source(List.of("http://localhost:3000", "http://127.0.0.1:3000"))))
                    .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                    .exceptionHandling(e -> e.authenticationEntryPoint((rq, rs, ex) -> rs.sendError(401)))
                    // Stands in for the sign-in proxy header / JWT filters: a signed-in request.
                    .addFilterBefore(new OncePerRequestFilter() {
                        @Override
                        protected void doFilterInternal(HttpServletRequest rq, HttpServletResponse rs, FilterChain fc)
                                throws jakarta.servlet.ServletException, java.io.IOException {
                            if (rq.getHeader(SIGNED_IN) != null) {
                                SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                                        "analyst", null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
                            }
                            fc.doFilter(rq, rs);
                        }
                    }, AuthorizationFilter.class)
                    .authorizeHttpRequests(WebSecurityConfig::authorizeRequests);
            return http.build();
        }
    }

    @Autowired
    FilterChainProxy springSecurityFilterChain;

    /** 200 when the request got through to the application, otherwise the chain's status. */
    private int status(String method, String path, Consumer<MockHttpServletRequest> tweak) throws Exception {
        String query = null;
        int q = path.indexOf('?');
        if (q >= 0) {
            query = path.substring(q + 1);
            path = path.substring(0, q);
        }
        MockHttpServletRequest request = new MockHttpServletRequest(method, BASE + path);
        request.setContextPath(BASE);
        request.setQueryString(query);
        tweak.accept(request);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain end = new MockFilterChain();
        try {
            springSecurityFilterChain.doFilter(request, response, end);
        } finally {
            SecurityContextHolder.clearContext();
        }
        return end.getRequest() != null ? 200 : response.getStatus();
    }

    private int anonymous(String method, String path) throws Exception {
        return status(method, path, r -> { });
    }

    private int signedIn(String method, String path) throws Exception {
        return status(method, path, r -> r.addHeader(SIGNED_IN, "1"));
    }

    @Test
    @DisplayName("Of all controller endpoints only the justified ones answer without a sign-in")
    void anonymousControllerEndpointsAreExactlyTheJustifiedOnes() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Controller.class));
        Set<String> open = new TreeSet<>();
        int probed = 0;
        for (BeanDefinition candidate : scanner.findCandidateComponents("ai.octryx")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            RequestMapping classMapping = AnnotatedElementUtils.findMergedAnnotation(type, RequestMapping.class);
            String[] roots = classMapping == null ? new String[]{""} : paths(classMapping);
            for (Method m : type.getDeclaredMethods()) {
                RequestMapping mapping = AnnotatedElementUtils.findMergedAnnotation(m, RequestMapping.class);
                if (mapping == null) {
                    continue;
                }
                // No method restriction: the endpoint answers every method - probe the two that matter.
                RequestMethod[] methods = mapping.method().length > 0 ? mapping.method()
                        : new RequestMethod[]{RequestMethod.GET, RequestMethod.POST};
                for (String root : roots) {
                    for (String sub : paths(mapping)) {
                        String pattern = join(root, sub);
                        for (RequestMethod method : methods) {
                            probed++;
                            if (anonymous(method.name(), sample(pattern)) != 401) {
                                open.add(method.name() + " " + pattern);
                            }
                        }
                    }
                }
            }
        }
        assertTrue(probed > 500, "Only " + probed + " endpoints probed - did the scan fail?");
        assertEquals(new TreeSet<>(JUSTIFIED_CONTROLLER_ENDPOINTS), open,
                "Endpoints reachable without a sign-in differ from the justified list");
    }

    @Test
    @DisplayName("The allow-list itself is the justified one")
    void allowListIsTheJustifiedOne() {
        Set<String> listed = PublicEndpoints.ALL.stream()
                .map(e -> e.method().name() + " " + e.pattern())
                .collect(Collectors.toCollection(TreeSet::new));
        assertEquals(new TreeSet<>(Set.of(
                "GET /actuator/health", "GET /actuator/health/liveness", "GET /actuator/health/readiness",
                "POST /api/auth/login", "POST /api/auth/trusted-session",
                "GET /api/auth/public/login-options", "GET /api/auth/public/providers",
                "POST /api/auth/prepare-oauth-login/*", "GET /oauth2/authorize",
                "GET /.well-known/oauth-protected-resource/**", "GET /.well-known/oauth-authorization-server/**",
                "GET /oauth/authorize", "POST /oauth/register", "POST /oauth/token", "POST /oauth/revoke",
                "GET /module-ui/**", "GET /api/blobs/download")), listed);
        for (PublicEndpoints.Entry e : PublicEndpoints.ALL) {
            assertNotNull(e.method(), "Every public entry names its method: " + e.pattern());
            assertTrue(e.reason() != null && !e.reason().isBlank(), "Every public entry says why: " + e.pattern());
        }
    }

    @Test
    @DisplayName("Translations, languages and namespaces need a sign-in (export handed out \"core\")")
    void translationsNeedSignIn() throws Exception {
        for (String path : List.of("/api/translations/export/en", "/api/translations/en",
                "/api/translations/en?authenticated=true", "/api/translations/en/core", "/api/translations/keys/core",
                "/api/translations/namespaces", "/api/translations/languages", "/api/languages", "/api/languages/active",
                "/api/namespaces", "/api/namespaces/public", "/api/i18n/translator", "/api/hello")) {
            assertEquals(401, anonymous("GET", path), path);
        }
        assertEquals(401, anonymous("POST", "/api/auth/register"));
        // ...and still answer once signed in.
        assertEquals(200, signedIn("GET", "/api/translations/export/en"));
        assertEquals(200, signedIn("GET", "/api/translations/en?authenticated=true"));
    }

    @Test
    @DisplayName("Actuator: only the three health probes are public")
    void actuatorOnlyHealthProbes() throws Exception {
        for (String probe : List.of("/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness")) {
            assertEquals(200, anonymous("GET", probe), probe);
            assertEquals(401, anonymous("POST", probe), probe);
        }
        for (String other : List.of("/actuator", "/actuator/", "/actuator/env", "/actuator/info", "/actuator/metrics",
                "/actuator/threaddump", "/actuator/configprops", "/actuator/beans", "/actuator/heapdump", "/actuator/loggers",
                "/actuator/health/db", "/actuator/health/liveness/x")) {
            assertEquals(401, anonymous("GET", other), other);
        }
    }

    @Test
    @DisplayName("User interface and module bundles: GET/HEAD only, never a backend path")
    void userInterfaceIsCodeOnly() throws Exception {
        for (String ui : List.of("/", "/index.html", "/assets/index-abc123.js", "/favicon.png", "/manifest.json",
                "/appbuilder/5/view", "/login", "/swagger-ui.html", "/v3/api-docs", "/h2-console")) {
            assertEquals(200, anonymous("GET", ui), ui);
        }
        assertEquals(200, anonymous("HEAD", "/"));
        assertEquals(401, anonymous("POST", "/appbuilder/5/view"));
        assertEquals(401, anonymous("PUT", "/index.html"));
        assertEquals(200, anonymous("GET", "/module-ui/demo-module/bundle.js"));
        assertEquals(401, anonymous("POST", "/module-ui/demo-module/bundle.js"));
        for (String backend : List.of("/api", "/api/menu", "/rest/x", "/internal/workflow/x", "/api/unknown/thing")) {
            assertEquals(401, anonymous("GET", backend), backend);
        }
        assertEquals(401, status("POST", "/internal/workflow/execute/x", r -> r.addHeader("X-Internal-Token", "t")));
    }

    @Test
    @DisplayName("Error page: the container's error dispatch renders, a direct GET /error needs a sign-in")
    void errorPage() throws Exception {
        assertEquals(401, anonymous("GET", "/error"));
        assertEquals(200, status("GET", "/error", r -> r.setDispatcherType(DispatcherType.ERROR)));
    }

    @Test
    @DisplayName("No blanket OPTIONS: a CORS preflight is answered by the CORS filter, any other OPTIONS needs a sign-in")
    void optionsOnlyAsPreflight() throws Exception {
        assertEquals(401, anonymous("OPTIONS", "/api/translations/export/en"));
        MockHttpServletRequest[] seen = new MockHttpServletRequest[1];
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockHttpServletRequest preflight = new MockHttpServletRequest("OPTIONS", BASE + "/api/menu");
        preflight.setContextPath(BASE);
        preflight.addHeader("Origin", "http://localhost:3000");
        preflight.addHeader("Access-Control-Request-Method", "GET");
        MockFilterChain end = new MockFilterChain();
        springSecurityFilterChain.doFilter(preflight, response, end);
        seen[0] = (MockHttpServletRequest) end.getRequest();
        assertNull(seen[0], "A preflight never reaches the application");
        assertEquals(200, response.getStatus());
        assertEquals("http://localhost:3000", response.getHeader("Access-Control-Allow-Origin"));
    }

    private static final Pattern VARIABLE = Pattern.compile("\\{[^}]+}");

    /** A concrete request path for a mapping pattern. */
    private static String sample(String pattern) {
        String p = VARIABLE.matcher(pattern).replaceAll(Matcher.quoteReplacement("x"));
        return p.replace("**", "x").replace("*", "x");
    }

    private static String[] paths(RequestMapping mapping) {
        String[] p = mapping.path().length > 0 ? mapping.path() : mapping.value();
        return p.length == 0 ? new String[]{""} : p;
    }

    private static String join(String root, String sub) {
        String r = root.endsWith("/") ? root.substring(0, root.length() - 1) : root;
        String s = sub.isEmpty() || sub.startsWith("/") ? sub : "/" + sub;
        String joined = r + s;
        return joined.isEmpty() ? "/" : joined;
    }
}
