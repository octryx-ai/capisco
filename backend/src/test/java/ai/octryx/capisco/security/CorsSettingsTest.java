package ai.octryx.capisco.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfigurationSource;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The allowed origins come from the Spring property, not only from the process environment. */
class CorsSettingsTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(CorsSettings.class);

    private static List<String> origins(CorsConfigurationSource source) {
        return source.getCorsConfiguration(new MockHttpServletRequest("GET", "/api/x")).getAllowedOrigins();
    }

    @Test
    @DisplayName("A value from a property source (e.g. backend/.env) is used - System.getenv alone ignored it")
    void originsFromTheSpringProperty() {
        runner.withPropertyValues("CORS_ALLOWED_ORIGINS=https://app.example, https://admin.example",
                        "spring.mvc.cors.allowed-origins=${CORS_ALLOWED_ORIGINS}")
                .run(ctx -> assertEquals(List.of("https://app.example", "https://admin.example"),
                        origins(ctx.getBean(CorsConfigurationSource.class))));
    }

    @Test
    @DisplayName("A frontend on another origin may send the page a workflow run starts from")
    void thePageHeaderPassesThePreflight() {
        runner.withPropertyValues("spring.mvc.cors.allowed-origins=https://app.example").run(ctx -> {
            var request = new MockHttpServletRequest("OPTIONS", "/api/workflows/1/execute");
            var config = ctx.getBean(CorsConfigurationSource.class).getCorsConfiguration(request);
            assertEquals(List.of("authorization", "content-type", "X-Capisco-Page"),
                    config.checkHeaders(List.of("authorization", "content-type", "X-Capisco-Page")));
        });
    }

    @Test
    @DisplayName("Without a setting only the local development origins are allowed")
    void localDefault() {
        runner.run(ctx -> assertEquals(List.of("http://localhost:3000", "http://127.0.0.1:3000"),
                origins(ctx.getBean(CorsConfigurationSource.class))));
    }
}
