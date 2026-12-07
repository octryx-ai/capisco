package ai.octryx.capisco.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.ServiceConfigurationError;
import java.util.ServiceLoader;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Loads what module providers contribute through {@link ServiceLoader}, keyed by id. A provider that fails, an
 * invalid id or an id already taken is logged and left out; it never stops the host.
 */
public final class ModuleContributions {

    private static final Logger log = LoggerFactory.getLogger(ModuleContributions.class);

    /** Lowercase words joined by dots or dashes, e.g. {@code mail} or {@code message.received}. */
    public static final Pattern ID = Pattern.compile("[a-z][a-z0-9]*([.-][a-z0-9]+)*");

    private ModuleContributions() {
    }

    public static <P, T> Map<String, T> load(Class<P> providerType, ClassLoader loader, Function<P, List<T>> contribute,
                                      Function<T, String> idOf, Map<String, T> taken) {
        Map<String, T> out = new LinkedHashMap<>(taken);
        var providers = ServiceLoader.load(providerType, loader).iterator();
        while (true) {
            P provider;
            try {
                if (!providers.hasNext()) break;
                provider = providers.next();
            } catch (ServiceConfigurationError e) {
                log.error("A {} could not be loaded: {}", providerType.getSimpleName(), e.getMessage());
                continue;
            }
            List<T> contributed;
            try {
                contributed = contribute.apply(provider);
            } catch (RuntimeException | LinkageError e) {
                log.error("{} {} failed and is left out: {}", providerType.getSimpleName(),
                        provider.getClass().getName(), e.toString());
                continue;
            }
            for (T item : contributed == null ? List.<T>of() : contributed) {
                add(out, item, idOf, provider.getClass().getName());
            }
        }
        return out;
    }

    public static <T> void add(Map<String, T> out, T item, Function<T, String> idOf, String source) {
        if (item == null) return;
        String id;
        try {
            id = idOf.apply(item);
        } catch (RuntimeException | LinkageError e) {
            log.error("A contribution of {} has no readable id and is left out: {}", source, e.toString());
            return;
        }
        if (id == null || !ID.matcher(id).matches()) {
            log.error("Contribution '{}' of {} left out: invalid id", id, source);
        } else if (out.containsKey(id)) {
            log.error("Contribution '{}' of {} left out: the id is taken", id, source);
        } else {
            out.put(id, item);
            log.info("'{}' registered by {}", id, source);
        }
    }
}
