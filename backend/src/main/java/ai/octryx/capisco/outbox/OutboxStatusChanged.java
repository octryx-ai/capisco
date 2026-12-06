package ai.octryx.capisco.outbox;

/** Published after a status change of a queued message is committed. */
public record OutboxStatusChanged(long outboxId, String channel, String sourceEntryUid, Long tenantId,
                                  OutboxStatus from, OutboxStatus to) {
}
