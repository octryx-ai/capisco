package ai.octryx.capisco.messaging.fixture;

import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapterProvider;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/** Test-only module whose provider fails. */
public class BrokenInboundProvider implements InboundAdapterProvider {

    @Override
    public List<InboundAdapter> adapters(MessagingHost host) {
        throw new IllegalStateException("broken module");
    }
}
