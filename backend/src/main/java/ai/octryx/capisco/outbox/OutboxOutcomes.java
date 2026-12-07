package ai.octryx.capisco.outbox;

import ai.octryx.capisco.moduleapi.channel.DeliveryReport;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

/** Applies a channel's report to the recipients and decides the message status that follows, without I/O. */
final class OutboxOutcomes {

    private OutboxOutcomes() {
    }

    /** Recipients the report does not mention count as deferred. */
    static void apply(DeliveryReport report, List<OutboxRecipient> open, Instant now) {
        for (OutboxRecipient recipient : open) {
            var line = report.recipients().stream()
                    .filter(o -> o.address() != null && o.address().trim().toLowerCase(Locale.ROOT)
                            .equals(recipient.getAddress()))
                    .findFirst();
            recipient.setStatus(line.map(DeliveryReport.RecipientOutcome::status).orElse(RecipientStatus.DEFERRED));
            recipient.setDetail(clip(line.map(DeliveryReport.RecipientOutcome::detail)
                    .orElse("Not reported by the channel")));
            recipient.setUpdatedAt(now);
        }
    }

    /**
     * Uncertain wins, so nothing is sent twice by accident; open recipients retry until the attempts are used up.
     * Without open recipients the message is SENT, PARTIAL or FAILED by what was accepted.
     */
    static OutboxStatus next(List<OutboxRecipient> all, int attempts, int maxAttempts) {
        if (all.stream().anyMatch(r -> r.getStatus() == RecipientStatus.UNCERTAIN)) return OutboxStatus.UNCERTAIN;
        if (all.stream().anyMatch(OutboxRecipient::open)) {
            return attempts < maxAttempts ? OutboxStatus.PENDING : OutboxStatus.FAILED;
        }
        long accepted = all.stream().filter(r -> r.getStatus() == RecipientStatus.ACCEPTED).count();
        if (accepted == all.size()) return OutboxStatus.SENT;
        return accepted > 0 ? OutboxStatus.PARTIAL : OutboxStatus.FAILED;
    }

    static String clip(String text) {
        if (text == null) return null;
        return text.length() > 1000 ? text.substring(0, 1000) : text;
    }
}
