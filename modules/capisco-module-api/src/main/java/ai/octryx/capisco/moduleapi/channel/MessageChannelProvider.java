package ai.octryx.capisco.moduleapi.channel;

import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/**
 * Entry point of a module that contributes senders, named in
 * {@code META-INF/services/ai.octryx.capisco.moduleapi.channel.MessageChannelProvider}. Asked once at start; a provider
 * that throws or a channel with an invalid or taken id is logged and left out.
 */
public interface MessageChannelProvider {

    List<MessageChannel> channels(MessagingHost host);
}
