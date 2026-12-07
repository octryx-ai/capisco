package ai.octryx.capisco.moduleapi.channel;

import java.util.List;

/** The outcome of one send attempt, one line per recipient. A recipient the report leaves out counts as deferred. */
public record DeliveryReport(List<RecipientOutcome> recipients) {

    public DeliveryReport {
        recipients = recipients == null ? List.of() : List.copyOf(recipients);
    }

    public record RecipientOutcome(String address, RecipientStatus status, String detail) {
    }

    /** The same status for every recipient of the message. */
    public static DeliveryReport all(List<String> addresses, RecipientStatus status, String detail) {
        return new DeliveryReport(addresses.stream().map(a -> new RecipientOutcome(a, status, detail)).toList());
    }
}
