package ai.octryx.capisco.moduleapi.messaging;

import java.util.Map;

/**
 * Starts the workflows subscribed to a trigger type a module registered. A repeated idempotency key for the same
 * trigger type starts nothing again.
 */
public interface TriggerGateway {

    /** Returns how many workflow runs were started. */
    int fire(String triggerType, long accountId, Map<String, Object> payload, String idempotencyKey);
}
