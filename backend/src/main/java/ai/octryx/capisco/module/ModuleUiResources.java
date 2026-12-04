package ai.octryx.capisco.module;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Serves a module's user interface without caching resource metadata, so a rebuilt bundle is not served under a stale Content-Length.
 * That mismatch aborts the script silently and leaves a blank module page; the bundles are small, so caching buys nothing.
 */
@Configuration
public class ModuleUiResources implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/module-ui/**")
                .addResourceLocations("classpath:/META-INF/resources/module-ui/")
                /*
                 * Zero rather than a short period: the length is read from the
                 * resource each time, which is the whole point. A period only
                 * shortens the window in which the answer is wrong.
                 */
                .setCachePeriod(0)
                .resourceChain(false);
    }
}
