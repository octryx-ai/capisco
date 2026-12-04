package ai.octryx.capisco.appbuilder.provider;

import java.util.List;
import java.util.Optional;

/**
 * Providers that exist because of configuration rather than code - e.g. one per READ
 * operation of a registered connector. Asked on every catalogue read and lookup, so a
 * connector registered in the platform is usable without a restart.
 */
public interface PageDataProviderSource {

    /** What the Builder lists. */
    List<PageDataProvider> providers();

    /** One provider by id - may also resolve ids that are not listed (e.g. a legacy alias). */
    default Optional<PageDataProvider> provider(String id) {
        return providers().stream().filter(p -> p.id().equals(id)).findFirst();
    }
}
