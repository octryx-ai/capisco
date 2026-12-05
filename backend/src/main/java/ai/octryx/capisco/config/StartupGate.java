package ai.octryx.capisco.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Answers API calls with 503 until the application reports ready, which it does only after the start-up work (initial
 * administrator, module tables, module registration). The port opens earlier, and a sign-in or staging preview in that
 * window failed - a failed sign-in even counted toward the lockout.
 */
@Configuration
public class StartupGate {

    static final String STARTING = "{\"error\":\"starting\",\"message\":\"Capisco is still starting. Try again in a moment.\"}";

    /** The filter itself, ahead of security so a refused call never reaches the sign-in or its lockout count. */
    static final class Filter extends OncePerRequestFilter {

        private final ApplicationAvailability availability;
        private volatile boolean open;

        Filter(ApplicationAvailability availability) {
            this.availability = availability;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            if (!open && availability.getReadinessState() == ReadinessState.ACCEPTING_TRAFFIC) {
                open = true;
            }
            if (open) {
                chain.doFilter(request, response);
                return;
            }
            response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            response.setHeader("Retry-After", "2");
            response.setContentType("application/json");
            response.getWriter().write(STARTING);
        }
    }

    @Bean
    public FilterRegistrationBean<Filter> startupGateFilter(ApplicationAvailability availability) {
        FilterRegistrationBean<Filter> registration = new FilterRegistrationBean<>(new Filter(availability));
        registration.addUrlPatterns("/api/*");
        registration.setName("startupGate");
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registration;
    }
}
