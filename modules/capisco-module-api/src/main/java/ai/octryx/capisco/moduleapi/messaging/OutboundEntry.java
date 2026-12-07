package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;
import java.util.Map;

/**
 * A public message a module sends in a conversation of one workspace. The host writes the sent entry and queues it
 * in the outbox in one transaction; {@code channelPayload} is added to the outbox payload under {@code channel}.
 * {@code externalId} is the channel's id of the message (for mail the Message-ID), so answers to it thread back.
 */
public record OutboundEntry(String channel, long workspaceId, String conversationReference, String parentEntryId,
                            String authorName, String authorAddress, List<String> recipients, String subject,
                            String bodyText, String bodyHtml, String externalId, Map<String, Object> channelPayload,
                            List<String> attachmentIds, String actor) {

    public OutboundEntry {
        recipients = recipients == null ? List.of() : List.copyOf(recipients);
        channelPayload = channelPayload == null ? Map.of() : channelPayload;
        attachmentIds = attachmentIds == null ? List.of() : List.copyOf(attachmentIds);
    }

    /** What the host stored and queued. */
    public record Sent(String conversationReference, String entryId, long outboxId) {
    }
}
