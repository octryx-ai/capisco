package ai.octryx.capisco.moduleapi.channel;

/**
 * A sender for one channel type, e.g. "mail". The host calls {@link #send} from its outbox worker, at most once at a
 * time per message, and records the report per recipient.
 */
public interface MessageChannel {

    /** Stable id stored on outbox rows: lowercase letters, digits and dashes. */
    String id();

    String label();

    /** Sends the message; an exception counts as a temporary failure for every open recipient. */
    DeliveryReport send(OutboundMessage message);

    /**
     * True when sending the same message again after an interrupted attempt cannot duplicate it (the target
     * deduplicates by the idempotency key). False by default: an interrupted attempt becomes uncertain.
     */
    default boolean resendSafeAfterInterruption() {
        return false;
    }
}
