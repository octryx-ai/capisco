package ai.octryx.capisco.messaging.fixture;

import ai.octryx.capisco.moduleapi.channel.DeliveryReport;
import ai.octryx.capisco.moduleapi.channel.MessageChannel;
import ai.octryx.capisco.moduleapi.channel.MessageChannelProvider;
import ai.octryx.capisco.moduleapi.channel.OutboundMessage;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/** Test-only module with one sender that accepts everything. */
public class FixtureChannelProvider implements MessageChannelProvider {

    @Override
    public List<MessageChannel> channels(MessagingHost host) {
        return List.of(new MessageChannel() {
            @Override public String id() { return "echo"; }
            @Override public String label() { return "Echo"; }

            @Override
            public DeliveryReport send(OutboundMessage message) {
                return DeliveryReport.all(message.recipients(), RecipientStatus.ACCEPTED, "echo");
            }
        });
    }
}
