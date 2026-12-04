package ai.octryx.capisco.moduleapi;

import java.util.Optional;
import java.util.Set;

/**
 * The tenants the signed-in user may see, for tables a module owns itself.
 * {@code Optional.empty()} means no restriction; an empty set means nothing, so the module's condition must match no row.
 */
public interface ModuleTenantScope {

    /**
     * @param kind the kind of key the module's own column stores.
     * @return empty for "no restriction"; otherwise the values that column may
     *         hold, possibly none at all.
     */
    Optional<Set<String>> visibleTenantKeys(ModuleTenantKeyKind kind);

    /**
     * Whether the caller is unrestricted - the same question as an empty
     * Optional above, for the places that only need to ask it.
     */
    boolean unrestricted();
}
