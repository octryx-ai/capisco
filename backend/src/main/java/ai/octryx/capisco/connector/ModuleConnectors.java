package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.ModuleTenantScope;
import ai.octryx.capisco.moduleapi.TenantDirectory;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import ai.octryx.capisco.moduleapi.connector.ConnectorProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.ServiceConfigurationError;
import java.util.ServiceLoader;
import java.util.regex.Pattern;

/**
 * The connector types modules contribute: every {@link ConnectorProvider} named in a module jar's
 * {@code META-INF/services/ai.octryx.capisco.moduleapi.connector.ConnectorProvider} on the class
 * path (or in the plugins folder on {@code loader.path}). Each provider is asked once, with a
 * {@link ConnectorHost} that offers the caller's tenant scope, the tenant directory and the
 * settings below {@code app.connectors.}.
 */
@Component
public class ModuleConnectors {

    private static final Logger log = LoggerFactory.getLogger(ModuleConnectors.class);
    /** A setting name below app.connectors.: lowercase words, dots and dashes - never a way out of the prefix. */
    static final Pattern SETTING = Pattern.compile("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)*");
    static final String PREFIX = "app.connectors.";

    private final List<Connector> connectors;

    @Autowired
    public ModuleConnectors(ModuleTenantScope tenantScope, TenantDirectory tenants, Environment environment) {
        this(host(tenantScope, tenants, environment), ModuleConnectors.class.getClassLoader());
    }

    /** Loads the providers visible to {@code loader} (tests pass their own). */
    public ModuleConnectors(ConnectorHost host, ClassLoader loader) {
        this.connectors = load(host, loader);
    }

    /** Fixed connectors, no discovery (tests). */
    public static ModuleConnectors of(List<Connector> connectors) {
        return new ModuleConnectors(connectors);
    }

    private ModuleConnectors(List<Connector> connectors) {
        this.connectors = List.copyOf(connectors);
    }

    public List<Connector> connectors() {
        return connectors;
    }

    static List<Connector> load(ConnectorHost host, ClassLoader loader) {
        var out = new ArrayList<Connector>();
        var providers = ServiceLoader.load(ConnectorProvider.class, loader).iterator();
        while (true) {
            ConnectorProvider provider;
            try {
                if (!providers.hasNext()) break;
                provider = providers.next();
            } catch (ServiceConfigurationError e) {
                log.error("A connector provider could not be loaded: {}", e.getMessage());
                continue;
            }
            String name = provider.getClass().getName();
            List<Connector> contributed;
            try {
                contributed = provider.connectors(host);
            } catch (RuntimeException | LinkageError e) {
                log.error("Connector provider {} failed and is left out: {}", name, e.toString());
                continue;
            }
            for (Connector c : contributed == null ? List.<Connector>of() : contributed) {
                if (c == null) continue;
                // The id is read once, here: a module whose id() throws or is invalid is left out, and one whose
                // id() would answer differently later is held to the first answer.
                String id;
                try {
                    id = c.id();
                } catch (RuntimeException | LinkageError e) {
                    log.error("A connector of module provider {} has no readable id and is left out: {}", name, e.toString());
                    continue;
                }
                if (id == null || !ConnectorRegistry.CONNECTOR_ID.matcher(id).matches()) {
                    log.error("Connector type '{}' of module provider {} left out: invalid id", id, name);
                    continue;
                }
                out.add(new FixedId(id, c));
                log.info("Connector type '{}' registered by module provider {}", id, name);
            }
        }
        return List.copyOf(out);
    }

    /** The module's own connector behind the id wrapper, to ask what else it implements (a telemetry source). */
    static Connector unwrap(Connector connector) {
        return connector instanceof FixedId f ? f.delegate() : connector;
    }

    /** A module connector with the id it answered first; everything else is the module's own. */
    record FixedId(String id, Connector delegate) implements Connector {
        @Override public String label() { return delegate.label(); }
        @Override public java.util.Set<ai.octryx.capisco.moduleapi.connector.AuthMode> authModes() { return delegate.authModes(); }
        @Override public List<ai.octryx.capisco.moduleapi.connector.ConnectorOperation> operations(
                ai.octryx.capisco.moduleapi.connector.ConnectorTarget target) { return delegate.operations(target); }
        @Override public List<FixedOperation> fixedOperations() { return delegate.fixedOperations(); }
    }

    /** The host as the module API sees it. Settings are read only below app.connectors. */
    static ConnectorHost host(ModuleTenantScope tenantScope, TenantDirectory tenants, Environment environment) {
        return new ConnectorHost() {
            @Override public ModuleTenantScope tenantScope() { return tenantScope; }
            @Override public TenantDirectory tenants() { return tenants; }

            @Override
            public Optional<String> setting(String name) {
                if (name == null || !SETTING.matcher(name).matches()) return Optional.empty();
                return Optional.ofNullable(environment.getProperty(PREFIX + name)).filter(v -> !v.isBlank());
            }

            @Override
            public Optional<List<String>> settingList(String name) {
                if (name == null || !SETTING.matcher(name).matches()) return Optional.empty();
                return Binder.get(environment).bind(PREFIX + name, Bindable.listOf(String.class)).map(List::copyOf)
                        .map(Optional::of).orElseGet(() -> environment.containsProperty(PREFIX + name)
                                ? Optional.of(List.of()) : Optional.empty());
            }
        };
    }
}
