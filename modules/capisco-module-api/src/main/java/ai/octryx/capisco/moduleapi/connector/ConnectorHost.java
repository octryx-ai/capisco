package ai.octryx.capisco.moduleapi.connector;

import ai.octryx.capisco.moduleapi.ModuleTenantScope;
import ai.octryx.capisco.moduleapi.TenantDirectory;

import java.util.List;
import java.util.Optional;

/**
 * What the host offers a {@link ConnectorProvider} when it builds its connectors.
 *
 * <p>Settings are read below {@code app.connectors.}: a connector of type {@code x} reads its own keys as
 * {@code x.<key>} (property {@code app.connectors.x.<key>}, environment variable {@code APP_CONNECTORS_X_<KEY>}).
 */
public interface ConnectorHost {

    /** The tenants the current caller may see - asked on every call, never cached across callers. */
    ModuleTenantScope tenantScope();

    /** All tenants of the installation (names for keys); read sparingly. */
    TenantDirectory tenants();

    /** One setting below {@code app.connectors.}; empty when not set. */
    Optional<String> setting(String name);

    /**
     * A list setting below {@code app.connectors.} (a YAML list or a comma-separated value); empty when not set,
     * {@code Optional.of(List.of())} when set to nothing.
     */
    Optional<List<String>> settingList(String name);
}
