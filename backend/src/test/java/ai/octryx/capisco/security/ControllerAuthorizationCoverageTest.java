package ai.octryx.capisco.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.access.prepost.PostAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Every mapped controller method (modules included) must carry an explicit access decision on method or class.
 * Public endpoints say so with @PreAuthorize("permitAll()").
 */
class ControllerAuthorizationCoverageTest {

    private static final String BASIS = "ai.octryx.capisco";

    @Test
    @DisplayName("Every controller endpoint has @PreAuthorize (on the method or on the class)")
    void everyEndpointIsProtected() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner =
                new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        scanner.addIncludeFilter(new AnnotationTypeFilter(Controller.class));

        List<String> gaps = new ArrayList<>();
        int checked = 0;

        for (BeanDefinition bd : scanner.findCandidateComponents(BASIS)) {
            Class<?> controller = Class.forName(bd.getBeanClassName());
            boolean classSecured = hasAuth(controller);

            for (Method m : controller.getDeclaredMethods()) {
                // Real endpoints only: methods with a (meta) @RequestMapping.
                if (AnnotatedElementUtils.findMergedAnnotation(m, RequestMapping.class) == null) {
                    continue;
                }
                checked++;
                if (!classSecured && !hasAuth(m)) {
                    gaps.add(controller.getSimpleName() + "#" + m.getName());
                }
            }
        }

        assertTrue(checked > 0, "No endpoints were found - did the scan fail?");
        assertTrue(gaps.isEmpty(),
                "Endpoints without a role check (" + gaps.size() + "):\n  "
                        + String.join("\n  ", gaps));
    }

    private boolean hasAuth(java.lang.reflect.AnnotatedElement el) {
        return AnnotatedElementUtils.findMergedAnnotation(el, PreAuthorize.class) != null
                || AnnotatedElementUtils.findMergedAnnotation(el, PostAuthorize.class) != null;
    }
}
