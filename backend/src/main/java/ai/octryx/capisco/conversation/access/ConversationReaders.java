package ai.octryx.capisco.conversation.access;

import java.util.Optional;

/** Looks up a user as a conversation reader on their behalf, e.g. before they are added as watcher or notified. */
public interface ConversationReaders {

    /** The active user as a reader through the page (or none); empty for an unknown or inactive user. */
    Optional<ConversationViewer> reader(String username, Long pageId);

    /** The tenant a notification to the user is filed under: the conversation's when they reach it, else their own. */
    Long notificationTenant(String username, Long conversationTenant);
}
