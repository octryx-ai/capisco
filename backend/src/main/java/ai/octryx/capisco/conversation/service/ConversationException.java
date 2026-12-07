package ai.octryx.capisco.conversation.service;

import org.springframework.http.HttpStatus;

/** A refused conversation command; {@code code} is an i18n key, the message English text for logs and tools. */
public class ConversationException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ConversationException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }

    /** Unknown and not visible look the same, so a reference cannot be probed. */
    public static ConversationException notFound() {
        return new ConversationException(HttpStatus.NOT_FOUND, "conversation.notFound", "Conversation not found");
    }

    public static ConversationException forbidden(String code, String message) {
        return new ConversationException(HttpStatus.FORBIDDEN, code, message);
    }

    public static ConversationException invalid(String code, String message) {
        return new ConversationException(HttpStatus.BAD_REQUEST, code, message);
    }
}
