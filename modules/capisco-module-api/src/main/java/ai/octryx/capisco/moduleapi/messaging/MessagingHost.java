package ai.octryx.capisco.moduleapi.messaging;

import ai.octryx.capisco.moduleapi.inbound.AccountSummary;

import java.util.List;
import java.util.Optional;

/**
 * What the host offers messaging modules: the conversation store, the outbox, workflow triggers, a record store,
 * secret sealing and the egress policy. Settings are read below {@code app.messaging.}; secrets are never settings.
 */
public interface MessagingHost {

    ConversationGateway conversations();

    OutboxGateway outbox();

    TriggerGateway triggers();

    /** One setting below {@code app.messaging.}; empty when not set. */
    Optional<String> setting(String name);

    default ModuleRecords records() {
        throw new UnsupportedOperationException("records");
    }

    default SecretSeal secrets() {
        throw new UnsupportedOperationException("secrets");
    }

    default NetworkAccess network() {
        throw new UnsupportedOperationException("network");
    }

    /** Resolves {@code ${NAME}} references through the environment values; an unknown reference stays as written. */
    default String resolveVariables(String text) {
        throw new UnsupportedOperationException("resolveVariables");
    }

    /** An active user by login name; empty when unknown or inactive. */
    default Optional<UserInfo> user(String username) {
        return Optional.empty();
    }

    /** The name of a workspace for display; empty when unknown. */
    default Optional<String> workspaceName(long id) {
        return Optional.empty();
    }

    /** The configured accounts of one adapter type, enabled or not, ordered by id. */
    default List<AccountSummary> inboundAccounts(String adapterType) {
        return List.of();
    }
}
