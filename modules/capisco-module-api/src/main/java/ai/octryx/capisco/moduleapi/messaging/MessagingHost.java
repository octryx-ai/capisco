package ai.octryx.capisco.moduleapi.messaging;

import java.util.Optional;

/**
 * What the host offers messaging modules: the conversation store, the outbox and workflow triggers. Settings are read
 * below {@code app.messaging.}; secrets are never settings but variable references on an account.
 */
public interface MessagingHost {

    ConversationGateway conversations();

    OutboxGateway outbox();

    TriggerGateway triggers();

    /** One setting below {@code app.messaging.}; empty when not set. */
    Optional<String> setting(String name);
}
