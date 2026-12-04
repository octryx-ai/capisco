package ai.octryx.capisco;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.support.SimpleBeanDefinitionRegistry;
import org.springframework.context.annotation.AnnotationBeanNameGenerator;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Host and modules share one context, so two components with the same bean name stop startup.
 * Reads scan candidates from class metadata and names them like Spring does; {@link #ALLOWED} entries must say why.
 */
class ModuleBeanNameTest {

    private static final String ROOT = "ai.octryx.capisco";

    /** Bean name -> reason two classes may carry it. */
    private static final Map<String, String> ALLOWED = Map.of();

    @Test
    void noTwoComponentsShareABeanName() {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(true);
        AnnotationBeanNameGenerator names = AnnotationBeanNameGenerator.INSTANCE;
        SimpleBeanDefinitionRegistry registry = new SimpleBeanDefinitionRegistry();

        Map<String, Set<String>> byName = new TreeMap<>();
        for (BeanDefinition candidate : scanner.findCandidateComponents(ROOT)) {
            byName.computeIfAbsent(names.generateBeanName(candidate, registry), k -> new TreeSet<>())
                    .add(candidate.getBeanClassName());
        }

        assertFalse(byName.isEmpty());

        List<String> clashes = new ArrayList<>();
        byName.forEach((name, classes) -> {
            if (classes.size() > 1 && !ALLOWED.containsKey(name)) {
                clashes.add(name + " <- " + classes);
            }
        });
        assertTrue(clashes.isEmpty(), "Bean names used by more than one component (host and modules share one"
                + " context; give one an explicit @Component/@RestController name):\n  "
                + String.join("\n  ", clashes));
    }
}
