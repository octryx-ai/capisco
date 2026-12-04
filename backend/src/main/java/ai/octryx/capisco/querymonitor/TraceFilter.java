package ai.octryx.capisco.querymonitor;

import ai.octryx.capisco.querymonitor.service.TraceService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Opens the trace for every HTTP call, outermost but for error handling, so filters and serialisation are covered too.
 * The id travels back as {@code X-Trace-Id}.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class TraceFilter extends OncePerRequestFilter {

    private final TraceService tracing;

    public TraceFilter(TraceService tracing) {
        this.tracing = tracing;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Do not record the monitoring page itself - otherwise after a short
        // while the list consists of nothing but its own polling.
        String p = request.getRequestURI();
        return p != null && p.startsWith("/api/query-monitor");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (!tracing.isOn()) {
            chain.doFilter(request, response);
            return;
        }
        String name = request.getMethod() + " " + request.getRequestURI();
        String id = tracing.begin(name, user());
        if (id != null) {
            response.setHeader("X-Trace-Id", id);
        }
        try {
            chain.doFilter(request, response);
        } finally {
            tracing.finish("HTTP " + response.getStatus());
        }
    }

    private String user() {
        try {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            return auth != null ? auth.getName() : null;
        } catch (Exception e) {
            return null;
        }
    }
}
