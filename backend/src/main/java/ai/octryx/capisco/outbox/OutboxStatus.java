package ai.octryx.capisco.outbox;

/**
 * Where a queued message stands. UNCERTAIN waits for a person: the channel may have taken it, so sending again could
 * duplicate it.
 */
public enum OutboxStatus {
    PENDING, SENDING, SENT, PARTIAL, FAILED, UNCERTAIN, CANCELLED;

    public boolean finished() {
        return this == SENT || this == PARTIAL || this == FAILED || this == CANCELLED;
    }
}
