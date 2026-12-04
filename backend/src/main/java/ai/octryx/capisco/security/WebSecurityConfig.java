package ai.octryx.capisco.security;

import ai.octryx.capisco.auth.trusted.TrustedHeaderAuthenticationFilter;
import jakarta.servlet.DispatcherType;
import ai.octryx.capisco.auth.trusted.TrustedHeaderSettings;
import ai.octryx.capisco.auth.trusted.TrustedHeaderUserService;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.application.security.ModuleApiAccessFilter;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true) // Ensure prePostEnabled is true for @PreAuthorize
public class WebSecurityConfig {
    
    @Autowired
    private JwtAuthenticationEntryPoint unauthorizedHandler;
    
    @Autowired
    private JwtTokenProvider tokenProvider;
    
    @Autowired
    private RepositoryUserDetailsService userDetailsService;
    
    @Bean
    public JwtAuthenticationFilter jwtAuthenticationFilter() {
        return new JwtAuthenticationFilter(tokenProvider, userDetailsService);
    }
    
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
    
    @Bean
    public DaoAuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        
        return authProvider;
    }
    
    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authConfig) throws Exception {
        return authConfig.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain filterChain(
            HttpSecurity http,
            List<CapiscoModuleDescriptor> moduleDescriptors,
            ApplicationAccessService applicationAccess,
            // Parameters, not fields: the user service needs
            // this class's PasswordEncoder - as fields they
            // would form a cycle.
            TrustedHeaderSettings trustedHeaderSettings,
            TrustedHeaderUserService trustedHeaderUsers,
            ModuleSwitch moduleSwitch,
            ai.octryx.capisco.mcp.McpSettings mcpSettings,
            @org.springframework.context.annotation.Lazy
                    ai.octryx.capisco.mcp.oauth.McpOAuthService mcpOAuth,
            org.springframework.beans.factory.ObjectProvider<
                            ai.octryx.capisco.reports.render.ReportRenderTickets>
                    reportRenderTickets,
            ai.octryx.capisco.reports.render.ReportRenderPort.Settings reportRenderPort,
            CorsConfigurationSource corsConfigurationSource)
            throws Exception {
        // Modern approach without using deprecated methods
        http
            .csrf(csrf -> csrf.disable())
            // The UI may be embedded in an iframe of a page on the same origin
            // (e.g. a host application behind the same reverse proxy).
            // Spring's default DENY would blank it.
            .headers(headers -> headers
                    .frameOptions(frame -> frame.sameOrigin())
                    // "no-store" everywhere except where RevalidatedResources
                    // answers with an ETag: there the browser must keep the
                    // body to be able to ask "still this?" and get a 304.
                    .cacheControl(cache -> cache.disable())
                    .addHeaderWriter(new org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter(
                            request -> !ai.octryx.capisco.ui.RevalidatedResources.isRevalidated(request),
                            new org.springframework.security.web.header.writers.CacheControlHeadersWriter())))
            // Origins from spring.mvc.cors.allowed-origins (CorsSettings)
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .exceptionHandling(exception -> exception
                .authenticationEntryPoint(unauthorizedHandler))
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            // Deny by default; the anonymous exceptions are PublicEndpoints, nothing else.
            .authorizeHttpRequests(WebSecurityConfig::authorizeRequests);
        
        http.authenticationProvider(authenticationProvider());
        http.addFilterBefore(jwtAuthenticationFilter(), UsernamePasswordAuthenticationFilter.class);
        // Before the JWT filter: with the sign-in proxy's headers present, they decide (inert unless enabled; not a @Bean).
        http.addFilterBefore(new TrustedHeaderAuthenticationFilter(trustedHeaderSettings, trustedHeaderUsers),
                JwtAuthenticationFilter.class);
        // The PDF renderer's print view: on the renderer's own port the only authentication
        // (sign-in proxy headers and tokens refused there), admitting nothing but the print view's calls of one page;
        // render credentials are refused on every other port. Before the sign-in proxy headers.
        http.addFilterBefore(new ai.octryx.capisco.reports.render.ReportRenderFilter(reportRenderTickets::getObject, reportRenderPort.port()),
                TrustedHeaderAuthenticationFilter.class);
        // Before all of them: on the MCP port the MCP token is the only authentication and sign-in proxy headers are refused;
        // on the main port MCP tokens and the MCP-only paths do not exist.
        http.addFilterBefore(new ai.octryx.capisco.mcp.McpGate(mcpSettings, mcpOAuth),
                ai.octryx.capisco.reports.render.ReportRenderFilter.class);
        // After the JWT filter, which provides the roles; not a @Bean, or Boot would also put it into the servlet chain.
        // The password gate runs first, so a session that must change its password gets that answer.
        http.addFilterAfter(new PasswordChangeGate(), JwtAuthenticationFilter.class);
        http.addFilterAfter(new ModuleApiAccessFilter(moduleDescriptors, applicationAccess, moduleSwitch),
                JwtAuthenticationFilter.class);

        return http.build();
    }

    /**
     * Without a sign-in only {@link PublicEndpoints} are open, and there is no blanket OPTIONS rule (CORS answers preflights).
     * Static so that {@code PublicEndpointsTest} probes these exact rules.
     */
    static void authorizeRequests(
            AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry auth) {
        // The container's error dispatch renders the status of a request that
        // has already been decided (401/403/404/500) - without this the 401 of
        // a lost context would mask the real error. A direct GET /error is an
        // ordinary request and needs a sign-in.
        auth.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
        for (PublicEndpoints.Entry entry : PublicEndpoints.ALL) {
            auth.requestMatchers(entry.method(), entry.pattern()).permitAll();
        }
        auth.requestMatchers(PublicEndpoints.USER_INTERFACE).permitAll();
        auth.anyRequest().authenticated();
    }
}
