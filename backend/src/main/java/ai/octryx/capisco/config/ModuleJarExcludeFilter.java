package ai.octryx.capisco.config;

import ai.octryx.capisco.CapiscoApplication;
import org.springframework.core.type.classreading.MetadataReader;
import org.springframework.core.type.classreading.MetadataReaderFactory;
import org.springframework.core.type.filter.TypeFilter;

import java.io.IOException;
import java.security.CodeSource;

/**
 * Keeps module jars out of the component scan, so a module cannot register or replace core beans; modules contribute
 * through the module API's ServiceLoader SPI only. Only classes from the core's own location (an exploded class folder
 * or the boot jar's {@code BOOT-INF/classes}) are scanned.
 */
public class ModuleJarExcludeFilter implements TypeFilter {

    private static final String OWN = ownLocation();

    @Override
    public boolean match(MetadataReader reader, MetadataReaderFactory factory) throws IOException {
        return !isCoreClass(reader.getResource().getURL().toString(), OWN);
    }

    /** Whether a scanned class at {@code url} is one of the core's own classes. */
    static boolean isCoreClass(String url, String own) {
        if (url == null) {
            return false;
        }
        if (url.startsWith("file:")) {
            return true;
        }
        if (own != null && !own.startsWith("file:") && url.startsWith(own)) {
            return true;
        }
        return url.contains("!/BOOT-INF/classes/") || url.contains("/!BOOT-INF/classes/!/");
    }

    private static String ownLocation() {
        try {
            CodeSource source = CapiscoApplication.class.getProtectionDomain().getCodeSource();
            return source == null || source.getLocation() == null ? null : source.getLocation().toString();
        } catch (SecurityException e) {
            return null;
        }
    }
}
