package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.messaging.LazyContributions;
import ai.octryx.capisco.messaging.ModuleContributions;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapterProvider;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/** The inbound adapter types modules contribute through {@link InboundAdapterProvider}. */
@Component
public class InboundAdapters {

    private final LazyContributions<InboundAdapter> adapters;

    @Autowired
    public InboundAdapters(ObjectProvider<MessagingHost> host) {
        this(host::getObject, InboundAdapters.class.getClassLoader());
    }

    /** Loads the providers visible to {@code loader} (tests pass their own). */
    public InboundAdapters(Supplier<MessagingHost> host, ClassLoader loader) {
        this(new LazyContributions<>(() -> ModuleContributions.load(InboundAdapterProvider.class, loader,
                p -> p.adapters(host.get()), InboundAdapter::type, Map.of())));
    }

    private InboundAdapters(LazyContributions<InboundAdapter> adapters) {
        this.adapters = adapters;
    }

    /** Fixed adapters, no discovery (tests). */
    public static InboundAdapters of(List<InboundAdapter> fixed) {
        Map<String, InboundAdapter> byType = new LinkedHashMap<>();
        fixed.forEach(a -> ModuleContributions.add(byType, a, InboundAdapter::type, "fixed"));
        return new InboundAdapters(new LazyContributions<>(() -> byType));
    }

    public Map<String, InboundAdapter> all() {
        return adapters.get();
    }

    public Optional<InboundAdapter> find(String type) {
        return Optional.ofNullable(type == null ? null : all().get(type));
    }
}
