package ai.octryx.capisco.moduleapi.channel;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A queued message handed to a channel; payload values may be null. {@code recipients} holds only those still open,
 * and {@code idempotencyKey} stays the same over every attempt, so a channel can derive a stable message id.
 */
public record OutboundMessage(long outboxId, String channel, String idempotencyKey, Long tenantId,
                              Map<String, Object> payload, List<String> recipients, int attempt) {

    public OutboundMessage {
        payload = payload == null ? Map.of() : Collections.unmodifiableMap(new LinkedHashMap<>(payload));
        recipients = recipients == null ? List.of() : List.copyOf(recipients);
    }
}
