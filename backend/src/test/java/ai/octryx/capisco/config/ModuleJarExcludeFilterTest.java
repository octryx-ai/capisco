package ai.octryx.capisco.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Module jars are never component-scanned into the core, even in a package below ai.octryx.capisco. */
class ModuleJarExcludeFilterTest {

    @Test
    @DisplayName("The core's own classes are scanned, a module jar's classes are not")
    void onlyCoreClasses() {
        String own = "jar:nested:/opt/capisco/app.jar/!BOOT-INF/classes/!/";
        assertTrue(ModuleJarExcludeFilter.isCoreClass("file:/work/backend/build/classes/java/main/ai/octryx/capisco/X.class", own));
        assertTrue(ModuleJarExcludeFilter.isCoreClass(own + "ai/octryx/capisco/X.class", own));
        assertFalse(ModuleJarExcludeFilter.isCoreClass("jar:file:/opt/capisco/plugins/prometheus.jar!/ai/octryx/capisco/modules/Y.class", own));
        assertFalse(ModuleJarExcludeFilter.isCoreClass("jar:nested:/opt/capisco/plugins/m.jar/!ai/octryx/capisco/Z.class", own));
        assertFalse(ModuleJarExcludeFilter.isCoreClass(null, own));
    }
}
