package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;
import java.util.Map;

/**
 * Puts a message into the host's transactional outbox; a channel sends it later. The same idempotency key on the same
 * channel returns the message already queued instead of a second one.
 */
public interface OutboxGateway {

    /** Queues the message and returns its outbox id. */
    long enqueue(String channel, String idempotencyKey, Map<String, Object> payload, List<String> recipients,
                 String sourceEntryId);
}
