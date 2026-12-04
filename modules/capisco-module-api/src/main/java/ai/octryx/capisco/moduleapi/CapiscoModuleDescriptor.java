package ai.octryx.capisco.moduleapi;

import java.util.List;

/**
 * Self-description of a module (plugin JAR), named in {@code META-INF/services/ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor} and discovered via {@link java.util.ServiceLoader}.
 * Needs a public no-argument constructor; a descriptor that fails to load or has an invalid id is left out.
 */
public interface CapiscoModuleDescriptor {

    /** Stable technical id, e.g. "my-module" (upsert key). */
    String getId();

    String getName();

    String getVersion();

    String getDescription();

    /** Icon of the tile (FontAwesome class or Lucide name). */
    String getIcon();

    /** Accent colour of the tile, e.g. "#7c3aed". */
    String getColor();

    /** Entry route in the host frontend, e.g. "/my-module". */
    String getStartPath();

    /** Menu items of the app sidebar (empty = tile only). */
    List<ModuleMenuItem> getMenuItems();

    /**
     * Path of the module's UI bundle (mount contract) that the host loads at
     * runtime - null while the UI still lives in the host bundle.
     */
    default String getUiBundlePath() { return null; }

    /**
     * Request path prefixes that belong to this module, e.g. {@code ["/api/my-module", "/rest/v1"]}, answered only for users who may see its application.
     * Empty by default; prefixes must be unambiguous across modules and host.
     */
    default List<String> getApiPathPrefixes() { return List.of(); }

    /**
     * Prefixes under {@link #getApiPathPrefixes()} reached by programs, not people, and therefore not gated on tile visibility.
     * Grants nothing: {@code @PreAuthorize} and the tenant filter still apply; empty by default.
     */
    default List<String> getMachineApiPathPrefixes() { return List.of(); }

    /**
     * The data sources this module needs, each as a key an operator binds in data source administration, never a name.
     * Unbound needs fail only on use, with {@link ModuleDataSourceNotBoundException}; empty by default.
     */
    default List<ModuleDataSourceNeed> getDataSourceNeeds() { return List.of(); }

    /**
     * The audience this module is written for, e.g. {@code ["ADMIN"]}; empty means every logged-in user.
     * Written onto the application once at first registration, after which the installation owns it.
     */
    default List<String> getDefaultRoles() { return List.of(); }
}
