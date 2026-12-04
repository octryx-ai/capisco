package ai.octryx.capisco.moduleapi;

import java.util.Optional;

/**
 * Host service that turns a module's declared need into a tenant-filtered {@link ModuleDataSourceBinding}.
 * Resolve late, when a request needs it, since a need may still be unbound at startup.
 */
public interface ModuleDataSources {

    /**
     * The binding for this key.
     *
     * @throws ModuleDataSourceNotBoundException when nothing is bound, the data source was deleted, or it cannot be connected to
     */
    ModuleDataSourceBinding require(String needKey);

    /**
     * The binding for this key if there is one - for a module that wants to
     * report "not configured yet" as a state instead of an error, e.g. on a
     * status screen.
     */
    Optional<ModuleDataSourceBinding> find(String needKey);
}
