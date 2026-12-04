package ai.octryx.capisco.application;

import ai.octryx.capisco.application.service.ModuleDescriptors;
import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;

import java.net.URL;
import java.net.URLClassLoader;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A module jar contributes its application through ServiceLoader
 * ({@code META-INF/services/ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor}) - no Spring bean of its own - and
 * the core's consumers receive it with their {@code List<CapiscoModuleDescriptor>}.
 */
class ModuleDescriptorsTest {

    private ClassLoader fixture() {
        URL folder = getClass().getClassLoader().getResource("module-descriptor-fixture/");
        assertNotNull(folder, "fixture folder on the test class path");
        return new URLClassLoader(new URL[]{folder}, getClass().getClassLoader());
    }

    @Test
    @DisplayName("Found through ServiceLoader; a descriptor without readable id and a missing class are left out")
    void discovered() {
        List<CapiscoModuleDescriptor> found = ModuleDescriptors.load(fixture());
        assertEquals(List.of("sample"), found.stream().map(CapiscoModuleDescriptor::getId).toList());
        assertEquals(List.of("/api/sample"), found.getFirst().getApiPathPrefixes());
        assertTrue(ModuleDescriptors.load(getClass().getClassLoader()).isEmpty(), "the plain class path has none");
    }

    @Test
    @DisplayName("Registered as beans: List<CapiscoModuleDescriptor> injection sees the module")
    void registeredAsBeans() throws Exception {
        DefaultListableBeanFactory factory = new DefaultListableBeanFactory();
        var constructor = ModuleDescriptors.class.getDeclaredConstructor(ClassLoader.class);
        constructor.setAccessible(true);
        constructor.newInstance(fixture()).postProcessBeanDefinitionRegistry(factory);
        List<CapiscoModuleDescriptor> beans = factory.getBeanProvider(CapiscoModuleDescriptor.class).orderedStream().toList();
        assertEquals(List.of("sample"), beans.stream().map(CapiscoModuleDescriptor::getId).toList());
    }
}
