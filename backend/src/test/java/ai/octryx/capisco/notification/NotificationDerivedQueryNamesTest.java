package ai.octryx.capisco.notification;

import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.repository.query.parser.PartTree;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * Every derived query name resolves against its entity; an unmappable name only fails at startup.
 * Parsed here as the container would, without a container or database.
 */
class NotificationDerivedQueryNamesTest {

    @Test
    @DisplayName("The inbox queries resolve against Notification")
    void theInboxQueriesResolve() {
        assertAllResolve(NotificationRepository.class, Notification.class);
    }

    @Test
    @DisplayName("The subtree query for recipients resolves against User")
    void theRecipientQueryResolves() {
        // The one that matters: it walks the ASSIGNMENT relation, and the
        // marker varchar sits beside it under a similar name.
        PartTree tree = new PartTree("findByAssignedTenant_IdIn", User.class);
        assertTrue(tree.getParts().iterator().hasNext(), "the name has to carry a condition");
    }

    /** Parses every declared finder of a repository the way the container does. */
    private static void assertAllResolve(Class<?> repository, Class<?> entity) {
        List<String> broken = new ArrayList<>();
        int checked = 0;
        for (Method method : repository.getDeclaredMethods()) {
            String name = method.getName();
            if (!name.startsWith("findBy") && !name.startsWith("countBy") && !name.startsWith("deleteBy")) {
                continue;
            }
            checked++;
            try {
                new PartTree(name, entity);
            } catch (RuntimeException e) {
                broken.add(name + " -> " + e.getMessage());
            }
        }
        assertTrue(checked > 0, "no derived queries were found - did the repository move?");
        if (!broken.isEmpty()) {
            fail("Derived query names that would stop the application from starting:\n  "
                    + String.join("\n  ", broken));
        }
    }
}
