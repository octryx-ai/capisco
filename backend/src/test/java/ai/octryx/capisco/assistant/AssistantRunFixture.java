package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.*;
import org.springframework.security.core.context.SecurityContextHolder;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Shared setup of the AssistantRunTest and AssistantModelSwitchTest tests. */
abstract class AssistantRunFixture {
    final CountDownLatch rejected = new CountDownLatch(1);

    final AssistantConversationTest.Identity identity =
            new AssistantConversationTest.Identity() {
                @Override
                public void requireScope(String scope) {
                    try {
                        super.requireScope(scope);
                    } catch (org.springframework.security.access.AccessDeniedException e) {
                        rejected.countDown();
                        throw e;
                    }
                }
            };

    final AssistantSettings settings =
            AssistantSafetyTest.settings("http://localhost/v1/chat/completions", "", true, "{}");

    class Store extends AssistantConversationStore {
        final AssistantConversation c = new AssistantConversation();

        Store() {
            super(null, identity, settings, null);
            c.id = "c";
            c.owner = "alice";
            c.scope = "alice:initial";
            c.createdAt = Instant.now();
        }

        @Override
        public AssistantConversation get(String id) {
            identity.requireScope(c.scope);
            if (!c.owner.equals(identity.owner())) throw new IllegalArgumentException();
            return c;
        }

        @Override
        public synchronized void append(String id, Object message) {
            get(id);
            var a = AssistantJson.array(c.transcript);
            a.add(AssistantJson.MAPPER.valueToTree(message));
            c.transcript = AssistantJson.write(a);
        }
    }

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
    }
}
