package ai.octryx.capisco.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

/**
 * CORS for the security chain. The allowed origins come from the Spring property
 * {@code spring.mvc.cors.allowed-origins}, so CORS_ALLOWED_ORIGINS works from the environment and from backend/.env alike.
 */
@Configuration
public class CorsSettings {

    static final String DEFAULT_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000";

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${spring.mvc.cors.allowed-origins:" + DEFAULT_ORIGINS + "}") String[] allowedOrigins) {
        return source(Arrays.stream(allowedOrigins).map(String::trim).filter(o -> !o.isEmpty()).toList());
    }

    /** The configuration for these origins; credentials allowed, so headers are listed instead of "*". */
    public static CorsConfigurationSource source(List<String> allowedOrigins) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(allowedOrigins);
        configuration.setAllowedMethods(List.of(HttpMethod.GET.name(), HttpMethod.POST.name(), HttpMethod.PUT.name(),
                HttpMethod.DELETE.name(), HttpMethod.PATCH.name(), HttpMethod.OPTIONS.name()));
        // X-Capisco-Page names the page a workflow run starts from (WorkflowRunScope).
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Tenant-Id",
                "X-Requested-With", "Accept", "Origin", "Access-Control-Request-Method",
                "Access-Control-Request-Headers", "Cache-Control", "X-Capisco-Page"));
        configuration.setExposedHeaders(List.of("Authorization", "Content-Type", "Access-Control-Allow-Origin",
                "Access-Control-Allow-Credentials"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(7200L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
