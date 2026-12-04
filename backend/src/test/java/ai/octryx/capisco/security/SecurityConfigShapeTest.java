package ai.octryx.capisco.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.security.config.annotation.web.configuration.WebSecurityCustomizer;
import org.springframework.security.web.SecurityFilterChain;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Static shape of the security setup: one chain without bypasses, and health without details. */
class SecurityConfigShapeTest {

    @Test
    @DisplayName("Health answers status only: no details, no components, only health exposed, no index")
    void healthWithoutDetails() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties p = yaml.getObject();
        assertNotNull(p);
        assertEquals("health", p.getProperty("management.endpoints.web.exposure.include"));
        assertEquals("never", p.getProperty("management.endpoint.health.show-details"));
        assertEquals("never", p.getProperty("management.endpoint.health.show-components"));
        assertEquals("false", p.getProperty("management.endpoints.web.discovery.enabled"));
        assertTrue(p.stringPropertyNames().stream().noneMatch(k -> k.startsWith("management.endpoints.web.exposure.exclude")
                || k.startsWith("management.endpoints.access") || k.startsWith("management.server")),
                "No other actuator exposure or separate management port");
    }

    @Test
    @DisplayName("One security chain, no ignoring(), and it uses these rules")
    void oneChainNoBypass() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Configuration.class));
        List<String> chains = new ArrayList<>();
        for (BeanDefinition candidate : scanner.findCandidateComponents("ai.octryx")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            if (type.getProtectionDomain().getCodeSource().getLocation().getPath().contains("/test/")) {
                continue; // test fixtures, such as this class's own chain
            }
            for (Method m : type.getDeclaredMethods()) {
                if (m.isAnnotationPresent(Bean.class) && (SecurityFilterChain.class.isAssignableFrom(m.getReturnType())
                        || WebSecurityCustomizer.class.isAssignableFrom(m.getReturnType()))) {
                    chains.add(type.getSimpleName() + "#" + m.getName());
                }
            }
        }
        assertEquals(List.of("WebSecurityConfig#filterChain"), chains);

        String source = Files.readString(Path.of(
                "src/main/java/ai/octryx/capisco/security/WebSecurityConfig.java"));
        assertEquals(1, count(source, ".authorizeHttpRequests(WebSecurityConfig::authorizeRequests)"));
        assertEquals(1, count(source, ".authorizeHttpRequests("), "The chain authorizes in one place only");
        // error dispatch, the PublicEndpoints loop, the user interface - nothing else.
        assertEquals(3, count(source, ".permitAll()"));
        assertEquals(0, count(source, "ignoring("));
        assertEquals(0, count(source, ".anonymous("));
    }

    private static int count(String text, String needle) {
        int n = 0;
        for (int i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length())) {
            n++;
        }
        return n;
    }
}
