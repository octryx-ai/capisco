package ai.octryx.capisco.ui;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Anonymous GETs outside {@link BasePath#BACKEND_PREFIXES} are let through for
 * the user interface. A controller mapped outside that list would therefore be
 * readable without signing in - this test is what keeps the list honest.
 */
class BackendPrefixCoverageTest {

    @Test
    @DisplayName("Every controller path lies below a backend prefix")
    void everyControllerBelowABackendPrefix() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Controller.class));
        List<String> outside = new ArrayList<>();
        for (BeanDefinition candidate : scanner.findCandidateComponents("ai.octryx")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            RequestMapping classMapping = AnnotatedElementUtils.findMergedAnnotation(type, RequestMapping.class);
            String[] roots = classMapping == null ? new String[]{""} : paths(classMapping);
            for (Method method : type.getDeclaredMethods()) {
                RequestMapping methodMapping = AnnotatedElementUtils.findMergedAnnotation(method, RequestMapping.class);
                if (methodMapping == null) {
                    continue;
                }
                for (String root : roots) {
                    for (String sub : paths(methodMapping)) {
                        String path = join(root, sub);
                        if (!BasePath.isBackendPath(path)) {
                            outside.add(type.getSimpleName() + "#" + method.getName() + " -> " + path);
                        }
                    }
                }
            }
        }
        assertTrue(outside.isEmpty(), "Mapped outside BasePath.BACKEND_PREFIXES - anonymous GET would reach them:\n  "
                + String.join("\n  ", outside));
    }

    @Test
    @DisplayName("APP_BASE_PATH is normalised to a servlet context path")
    void normalize() {
        assertEquals("", BasePath.normalize(null));
        assertEquals("", BasePath.normalize("/"));
        assertEquals("/capisco", BasePath.normalize("/capisco/"));
        assertEquals("/capisco", BasePath.normalize("capisco"));
        assertThrows(IllegalStateException.class, () -> BasePath.normalize("/prefix/../x"));
        assertThrows(IllegalStateException.class, () -> BasePath.normalize("/prefix/x y"));
    }

    @Test
    @DisplayName("Backend paths are recognised, UI routes are not")
    void backendPaths() {
        assertTrue(BasePath.isBackendPath("/api/menu"));
        assertTrue(BasePath.isBackendPath("/actuator/health"));
        assertTrue(BasePath.isBackendPath("/module-ui/demo-module/bundle.js"));
        assertTrue(BasePath.isBackendPath("/api"));
        assertFalse(BasePath.isBackendPath("/demo-module"));
        assertFalse(BasePath.isBackendPath("/appbuilder/5/view"));
        assertFalse(BasePath.isBackendPath("/apiary"));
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
