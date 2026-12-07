package ai.octryx.capisco;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.stereotype.Component;

import java.lang.reflect.Constructor;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A bean with more than one constructor needs one marked {@code @Autowired}; otherwise Spring looks for a default
 * constructor and the application does not start, which no unit test of the class itself notices.
 */
class BeanConstructorGuardTest {

    @Test
    @DisplayName("Every component with several constructors names the one Spring uses")
    void constructorsAreChosen() throws ClassNotFoundException {
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Component.class));
        List<String> unclear = new ArrayList<>();
        int seen = 0;
        for (var candidate : scanner.findCandidateComponents("ai.octryx.capisco")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            if (type.isInterface() || Modifier.isAbstract(type.getModifiers())) continue;
            seen++;
            Constructor<?>[] constructors = type.getDeclaredConstructors();
            if (constructors.length < 2) continue;
            boolean chosen = Arrays.stream(constructors).anyMatch(c -> c.isAnnotationPresent(Autowired.class));
            boolean defaultOne = Arrays.stream(constructors).anyMatch(c -> c.getParameterCount() == 0);
            if (!chosen && !defaultOne) unclear.add(type.getName());
        }
        assertTrue(seen > 200, "only " + seen + " components found - the scan is probably broken");
        assertEquals(List.of(), unclear, "add @Autowired to the constructor Spring should use");
    }
}
