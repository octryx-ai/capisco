package ai.octryx.capisco.reports.render;

import org.apache.catalina.connector.Connector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The renderer's own port: the renderer runs page JavaScript, so it must never reach the main port that trusts the
 * sign-in proxy's headers. Here only render tickets and render sessions authenticate (see {@link ReportRenderFilter}),
 * and the network policy admits the renderer to this port only.
 */
@Configuration
public class ReportRenderPort {

    private static final Logger log = LoggerFactory.getLogger(ReportRenderPort.class);

    /** 0 = no own port: render headers are accepted on the main port (local development only). */
    public record Settings(int port) {
        public boolean ownPort() {
            return port > 0;
        }
    }

    @Bean
    public Settings reportRenderSettings(@Value("${capisco.reports.render.port:0}") int port) {
        if (port != 0 && (port < 1024 || port > 65535)) {
            throw new IllegalStateException("capisco.reports.render.port must be 0 or between 1024 and 65535");
        }
        return new Settings(port);
    }

    @Bean
    public WebServerFactoryCustomizer<TomcatServletWebServerFactory> reportRenderConnector(Settings settings) {
        return factory -> {
            if (!settings.ownPort()) {
                return;
            }
            Connector connector = new Connector(TomcatServletWebServerFactory.DEFAULT_PROTOCOL);
            connector.setPort(settings.port());
            factory.addAdditionalConnectors(connector);
            log.info("Report render port {} open: print view files and render sessions only", settings.port());
        };
    }
}
