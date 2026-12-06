package ai.octryx.capisco.messaging;

import ai.octryx.capisco.moduleapi.channel.MessageChannel;
import ai.octryx.capisco.moduleapi.channel.MessageChannelProvider;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** The senders the outbox can use: every {@link MessageChannel} contributed by a module's {@link MessageChannelProvider}. */
@Component
public class MessageChannels {

    private final LazyContributions<MessageChannel> channels;

    @Autowired
    public MessageChannels(ObjectProvider<MessagingHost> host) {
        this(host::getObject, MessageChannels.class.getClassLoader());
    }

    MessageChannels(java.util.function.Supplier<MessagingHost> host, ClassLoader loader) {
        this(new LazyContributions<>(() -> ModuleContributions.load(MessageChannelProvider.class, loader,
                p -> p.channels(host.get()), MessageChannel::id, Map.of())));
    }

    private MessageChannels(LazyContributions<MessageChannel> channels) {
        this.channels = channels;
    }

    /** Fixed channels, no discovery (tests). */
    public static MessageChannels of(List<MessageChannel> fixed) {
        Map<String, MessageChannel> byId = new LinkedHashMap<>();
        fixed.forEach(c -> ModuleContributions.add(byId, c, MessageChannel::id, "fixed"));
        return new MessageChannels(new LazyContributions<>(() -> byId));
    }

    public Map<String, MessageChannel> all() {
        return channels.get();
    }

    public Optional<MessageChannel> find(String id) {
        return Optional.ofNullable(id == null ? null : all().get(id));
    }

    public Set<String> ids() {
        return all().keySet();
    }
}
