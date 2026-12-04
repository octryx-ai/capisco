package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.support.BeanDefinitionRegistryPostProcessor;
import org.springframework.beans.factory.support.RootBeanDefinition;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.ServiceConfigurationError;
import java.util.ServiceLoader;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Registers every {@link CapiscoModuleDescriptor} a module jar names under {@code META-INF/services} as a bean, so
 * module jars contribute without registering Spring beans themselves. A descriptor that cannot be loaded, throws, or
 * has an invalid or duplicate id is logged and left out.
 */
@Component
public class ModuleDescriptors implements BeanDefinitionRegistryPostProcessor {

    private static final Logger log = LoggerFactory.getLogger(ModuleDescriptors.class);
    /** A module id: lowercase letters, digits and dashes. */
    static final Pattern MODULE_ID = Pattern.compile("[a-z][a-z0-9-]{0,63}");

    private final ClassLoader loader;

    public ModuleDescriptors() {
        this(ModuleDescriptors.class.getClassLoader());
    }

    /** Discovers with {@code loader} (tests pass their own). */
    ModuleDescriptors(ClassLoader loader) {
        this.loader = loader;
    }

    @Override
    public void postProcessBeanDefinitionRegistry(BeanDefinitionRegistry registry) {
        for (CapiscoModuleDescriptor descriptor : load(loader)) {
            String name = "moduleDescriptor." + descriptor.getId();
            if (registry.containsBeanDefinition(name)) {
                log.error("Module '{}' is already registered; the second descriptor is left out", descriptor.getId());
                continue;
            }
            RootBeanDefinition definition = new RootBeanDefinition(CapiscoModuleDescriptor.class, () -> descriptor);
            registry.registerBeanDefinition(name, definition);
        }
    }

    /** The descriptors visible to {@code loader} (tests pass their own). */
    public static List<CapiscoModuleDescriptor> load(ClassLoader loader) {
        List<CapiscoModuleDescriptor> out = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        var it = ServiceLoader.load(CapiscoModuleDescriptor.class, loader).iterator();
        while (true) {
            CapiscoModuleDescriptor descriptor;
            try {
                if (!it.hasNext()) break;
                descriptor = it.next();
            } catch (ServiceConfigurationError | LinkageError e) {
                log.error("A module descriptor could not be loaded: {}", e.getMessage());
                continue;
            }
            String id;
            try {
                id = descriptor.getId();
            } catch (RuntimeException | LinkageError e) {
                log.error("Module descriptor {} has no readable id and is left out: {}",
                        descriptor.getClass().getName(), e.toString());
                continue;
            }
            if (id == null || !MODULE_ID.matcher(id).matches() || !ids.add(id)) {
                log.error("Module descriptor {} left out: invalid or duplicate id '{}'", descriptor.getClass().getName(), id);
                continue;
            }
            out.add(new FixedIdDescriptor(id, descriptor));
            log.info("Module '{}' registered by {}", id, descriptor.getClass().getName());
        }
        return List.copyOf(out);
    }

    /** A module's descriptor with the id it answered first; everything else is the module's own. */
    record FixedIdDescriptor(String id, CapiscoModuleDescriptor delegate) implements CapiscoModuleDescriptor {
        @Override public String getId() { return id; }
        @Override public String getName() { return delegate.getName(); }
        @Override public String getVersion() { return delegate.getVersion(); }
        @Override public String getDescription() { return delegate.getDescription(); }
        @Override public String getIcon() { return delegate.getIcon(); }
        @Override public String getColor() { return delegate.getColor(); }
        @Override public String getStartPath() { return delegate.getStartPath(); }
        @Override public List<ai.octryx.capisco.moduleapi.ModuleMenuItem> getMenuItems() { return delegate.getMenuItems(); }
        @Override public String getUiBundlePath() { return delegate.getUiBundlePath(); }
        @Override public List<String> getApiPathPrefixes() { return delegate.getApiPathPrefixes(); }
        @Override public List<String> getMachineApiPathPrefixes() { return delegate.getMachineApiPathPrefixes(); }
        @Override public List<ai.octryx.capisco.moduleapi.ModuleDataSourceNeed> getDataSourceNeeds() { return delegate.getDataSourceNeeds(); }
        @Override public List<String> getDefaultRoles() { return delegate.getDefaultRoles(); }
    }
}
