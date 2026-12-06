package ai.octryx.capisco.messaging;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;

/** Contributions loaded once, on first use, so module providers see a fully started host; the order stays as loaded. */
public final class LazyContributions<T> {

    private final Supplier<Map<String, T>> loader;
    private volatile Map<String, T> loaded;

    public LazyContributions(Supplier<Map<String, T>> loader) {
        this.loader = loader;
    }

    public Map<String, T> get() {
        Map<String, T> current = loaded;
        if (current != null) return current;
        synchronized (this) {
            if (loaded == null) loaded = Collections.unmodifiableMap(new LinkedHashMap<>(loader.get()));
            return loaded;
        }
    }
}
