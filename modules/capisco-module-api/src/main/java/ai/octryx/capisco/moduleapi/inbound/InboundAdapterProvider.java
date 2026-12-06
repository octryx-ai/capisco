package ai.octryx.capisco.moduleapi.inbound;

import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/**
 * Entry point of a module that contributes inbound adapters, named in
 * {@code META-INF/services/ai.octryx.capisco.moduleapi.inbound.InboundAdapterProvider}. Asked once at start; a provider
 * that throws or an adapter with an invalid or taken type is logged and left out.
 */
public interface InboundAdapterProvider {

    List<InboundAdapter> adapters(MessagingHost host);
}
