package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * A received message an adapter hands to the host. {@code externalId} is the channel's own id of the message (for
 * mail the Message-ID); {@code references} are the external ids it answers, most recent last.
 */
public record InboundEntry(String channel, long accountId, String externalId, List<String> references,
                           String conversationReference, String fromAddress, String fromName, List<String> to,
                           List<String> cc, String subject, String bodyText, String bodyHtml) {

    public InboundEntry {
        references = references == null ? List.of() : List.copyOf(references);
        to = to == null ? List.of() : List.copyOf(to);
        cc = cc == null ? List.of() : List.copyOf(cc);
    }
}
