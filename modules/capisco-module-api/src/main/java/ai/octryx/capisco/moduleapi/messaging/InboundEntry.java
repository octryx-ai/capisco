package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * A received message an adapter hands to the host. {@code externalId} is the channel's own id of the message (for
 * mail the Message-ID); {@code references} are the external ids it answers, most recent last.
 * {@code placement} says whether the host threads it ({@link Placement#THREAD}) or the module already decided.
 */
public record InboundEntry(String channel, long accountId, String externalId, List<String> references,
                           String conversationReference, String fromAddress, String fromName, List<String> to,
                           List<String> cc, String subject, String bodyText, String bodyHtml, Placement placement,
                           List<InboundAttachment> attachments) {

    /**
     * Where the entry goes: THREAD by references right to left, then by conversation reference, else new; INTO only
     * the conversation of {@code conversationReference}; NEW always a new conversation.
     */
    public enum Placement { THREAD, INTO, NEW }

    public InboundEntry {
        references = references == null ? List.of() : List.copyOf(references);
        to = to == null ? List.of() : List.copyOf(to);
        cc = cc == null ? List.of() : List.copyOf(cc);
        placement = placement == null ? Placement.THREAD : placement;
        attachments = attachments == null ? List.of() : List.copyOf(attachments);
    }

    /** A message the host threads itself, without attachments. */
    public InboundEntry(String channel, long accountId, String externalId, List<String> references,
                        String conversationReference, String fromAddress, String fromName, List<String> to,
                        List<String> cc, String subject, String bodyText, String bodyHtml) {
        this(channel, accountId, externalId, references, conversationReference, fromAddress, fromName, to, cc, subject,
                bodyText, bodyHtml, Placement.THREAD, List.of());
    }
}
