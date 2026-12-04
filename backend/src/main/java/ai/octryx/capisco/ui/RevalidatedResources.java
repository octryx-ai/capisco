package ai.octryx.capisco.ui;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

import java.io.IOException;

/**
 * Large, rarely changing reads (translations, reference lists) revalidated by ETag, answering 304 when unchanged.
 * Sets "private, no-cache" before the controller, since Spring Security would otherwise send "no-store".
 */
@Configuration
public class RevalidatedResources {

    static final String[] PATHS = {
            "/api/translations/*", "/api/translations/namespaces",
            "/api/appbuilder/mapping-lists/*"
    };

    /** Whether a request is one of these reads - security leaves their Cache-Control alone. */
    public static boolean isRevalidated(HttpServletRequest request) {
        if (!"GET".equals(request.getMethod()) && !"HEAD".equals(request.getMethod())) return false;
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.startsWith("/api/translations/") || path.startsWith("/api/appbuilder/mapping-lists/");
    }

    @Bean
    public FilterRegistrationBean<ShallowEtagHeaderFilter> revalidatedResourcesFilter() {
        ShallowEtagHeaderFilter filter = new ShallowEtagHeaderFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                            FilterChain chain) throws ServletException, IOException {
                if ("GET".equals(request.getMethod())) {
                    response.setHeader("Cache-Control", "no-cache, private");
                }
                super.doFilterInternal(request, response, chain);
            }
        };
        FilterRegistrationBean<ShallowEtagHeaderFilter> registration = new FilterRegistrationBean<>(filter);
        registration.addUrlPatterns(PATHS);
        registration.setName("revalidatedResources");
        return registration;
    }
}
