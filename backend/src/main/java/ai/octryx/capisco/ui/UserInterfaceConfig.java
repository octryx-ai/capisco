package ai.octryx.capisco.ui;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.servlet.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;

/**
 * Serves the built UI from {@code APP_UI_LOCATION} below {@code APP_BASE_PATH}, filling the base path into index.html in memory.
 * Unknown non-backend GETs get index.html for deep links; without the directory (local Vite) nothing is registered.
 */
@Configuration
public class UserInterfaceConfig implements WebMvcConfigurer {

    private static final Logger logger = LoggerFactory.getLogger(UserInterfaceConfig.class);
    static final String PLACEHOLDER = "/__APP_BASE__/";

    private final String basePath;
    private final Path uiDirectory;
    private final String countBudgetMs;
    private final String countCap;
    /** Fixed vocabulary, never user input - written into a script element. */
    private final String authMode;

    public UserInterfaceConfig(@Value("${app.base-path:/}") String basePath,
                               @Value("${app.ui.location:/app/ui}") String uiLocation,
                               @Value("${APP_TABLE_COUNT_BUDGET_MS:}") String countBudgetMs,
                               @Value("${APP_TABLE_COUNT_CAP:}") String countCap,
                               @Value("${app.auth.trusted-header.enabled:false}") boolean trustedHeader,
                               @Value("${app.auth.local-login.enabled:true}") boolean localLogin) {
        this.basePath = BasePath.normalize(basePath);
        this.uiDirectory = Path.of(uiLocation);
        this.countBudgetMs = digitsOnly(countBudgetMs);
        this.countCap = digitsOnly(countCap);
        this.authMode = trustedHeader ? (localLogin ? "trusted+local" : "trusted") : "local";
    }

    /**
     * Only a plain number goes into the page - the value lands inside a script
     * element, so anything else would be an injection, not a setting.
     */
    static String digitsOnly(String value) {
        String v = value == null ? "" : value.trim();
        return v.matches("[0-9]{1,9}") ? v : "";
    }

    /** APP_BASE_PATH as the context path; "/capisco/" and "/capisco" mean the same. */
    @Bean
    public WebServerFactoryCustomizer<ConfigurableServletWebServerFactory> basePathCustomizer() {
        return factory -> {
            if (!basePath.isEmpty()) {
                factory.setContextPath(basePath);
                logger.info("Serving under base path {}", basePath);
            }
        };
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path index = uiDirectory.resolve("index.html");
        if (!Files.isReadable(index)) {
            logger.info("No user interface at {} - the backend serves the API only", uiDirectory);
            return;
        }
        String location = uiDirectory.toUri().toString();
        Resource indexHtml = indexWithBasePath(index);

        // Content-hashed bundles: a new release has new names, so these never change.
        registry.addResourceHandler("/assets/**")
                .addResourceLocations(location + "assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .resourceChain(true);

        // Everything else: the few root files, and index.html for client-side
        // routes. Never cached, or a new release stays invisible.
        registry.addResourceHandler("/**")
                .addResourceLocations(location)
                .setCacheControl(CacheControl.noCache())
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        if (resourcePath.isEmpty() || resourcePath.equals("index.html")) {
                            return indexHtml;
                        }
                        Resource file = super.getResource(resourcePath, location);
                        if (file != null) {
                            return file;
                        }
                        // A missing asset is a 404, not the app: the browser would
                        // otherwise parse HTML as JavaScript and fail obscurely.
                        if (resourcePath.startsWith("assets/") || BasePath.isBackendPath("/" + resourcePath)) {
                            return null;
                        }
                        return indexHtml;
                    }
                });
        logger.info("User interface served from {}", uiDirectory);
    }

    /**
     * The base path itself ("/capisco/"): a resource handler never sees an
     * empty path, so it is forwarded to index.html explicitly.
     */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        if (Files.isReadable(uiDirectory.resolve("index.html"))) {
            registry.addViewController("/").setViewName("forward:/index.html");
        }
    }

    /** index.html with the base path filled in, held in memory. */
    private Resource indexWithBasePath(Path index) {
        try {
            String html = Files.readString(index, StandardCharsets.UTF_8)
                    .replace(PLACEHOLDER, basePath + "/")
                    .replace("\"__APP_COUNT_BUDGET_MS__\"", "\"" + countBudgetMs + "\"")
                    .replace("\"__APP_COUNT_CAP__\"", "\"" + countCap + "\"")
                    .replace("\"__APP_AUTH_MODE__\"", "\"" + authMode + "\"");
            byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
            return new ByteArrayResource(bytes, "index.html") {
                @Override
                public String getFilename() {
                    return "index.html";
                }

                @Override
                public long lastModified() throws IOException {
                    return Files.getLastModifiedTime(index).toMillis();
                }
            };
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read " + index, e);
        }
    }
}
