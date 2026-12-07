package ai.octryx.capisco.moduleapi.messaging;

/**
 * A file that came with a received message; the host stores it through its attachment store under the entry's
 * access rules. {@code contentId} links an inline part to its place in the HTML body; null for a plain attachment.
 */
public record InboundAttachment(String filename, String mediaType, String contentId, boolean inline, byte[] content) {

    public InboundAttachment {
        content = content == null ? new byte[0] : content;
    }
}
