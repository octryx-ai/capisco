package ai.octryx.capisco.moduleapi.channel;

/**
 * What a channel knows about one recipient after a send attempt. {@link #UNCERTAIN} means the other side may have
 * accepted the message, so the host does not send it again without a deliberate decision.
 */
public enum RecipientStatus {
    /** Accepted by the next hop (not proof of delivery). */
    ACCEPTED,
    /** Temporary failure; the host retries with backoff. */
    DEFERRED,
    /** Permanent failure; never retried. */
    REJECTED,
    /** Unknown outcome, e.g. the connection broke after the message was handed over. */
    UNCERTAIN
}
