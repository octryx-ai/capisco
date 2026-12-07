package ai.octryx.capisco.moduleapi.messaging;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Starts the workflows subscribed to a trigger type a module registered. A repeated idempotency key for the same
 * trigger type starts nothing again.
 */
public interface TriggerGateway {

    /** Returns how many workflow runs were started. */
    int fire(String triggerType, long accountId, Map<String, Object> payload, String idempotencyKey);

    /** Runs published workspace hook subscriptions in order within one deadline, or throws on failure. */
    default List<Map<String, Object>> runWorkspaceHook(String type, long workspace, Map<String, Object> input,
                                                       Duration timeout) {
        return List.of();
    }

    /** Whether the current thread is running a synchronous workspace hook. */
    default boolean insideWorkspaceHook() {
        return false;
    }

    /** Starts the workspace's subscribed workflows for an event once the current change is saved; a repeated key starts nothing. */
    default void publishWorkspaceEvent(String type, long workspace, Map<String, Object> payload, String key) {
    }
}
