package ai.octryx.capisco.messaging;

import ai.octryx.capisco.moduleapi.messaging.ConversationGateway;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import ai.octryx.capisco.moduleapi.messaging.OutboxGateway;
import ai.octryx.capisco.moduleapi.messaging.TriggerGateway;
import ai.octryx.capisco.outbox.OutboxService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The host as messaging modules see it. Collaborators are looked up on use, so providers can be loaded while the
 * conversation, outbox and workflow services are still being wired.
 */
@Component
public class PlatformMessagingHost implements MessagingHost {

    private static final Pattern SETTING = Pattern.compile("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)*");
    private static final String PREFIX = "app.messaging.";

    private final ObjectProvider<ConversationGateway> conversations;
    private final ObjectProvider<OutboxService> outbox;
    private final ObjectProvider<TriggerGateway> triggers;
    private final Environment environment;

    public PlatformMessagingHost(ObjectProvider<ConversationGateway> conversations, ObjectProvider<OutboxService> outbox,
                                 ObjectProvider<TriggerGateway> triggers, Environment environment) {
        this.conversations = conversations;
        this.outbox = outbox;
        this.triggers = triggers;
        this.environment = environment;
    }

    @Override
    public ConversationGateway conversations() {
        return conversations.getObject();
    }

    @Override
    public OutboxGateway outbox() {
        return (channel, key, payload, recipients, sourceEntryId) -> outbox.getObject().enqueue(
                new OutboxService.Request(null, channel, key, payload, recipients, sourceEntryId, "module"));
    }

    @Override
    public TriggerGateway triggers() {
        return triggers.getObject();
    }

    @Override
    public Optional<String> setting(String name) {
        if (name == null || !SETTING.matcher(name).matches()) return Optional.empty();
        return Optional.ofNullable(environment.getProperty(PREFIX + name)).filter(v -> !v.isBlank());
    }
}
