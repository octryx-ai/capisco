package ai.octryx.capisco.mcp;

import org.apache.catalina.connector.Connector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The MCP connector. Its own port lets the network policy admit the ingress for MCP clients to exactly this listener,
 * while the main port stays reachable from the login proxy only - which is what makes the sign-in proxy's identity headers
 * trustworthy there.
 */
@Configuration
public class McpPort {

    private static final Logger log = LoggerFactory.getLogger(McpPort.class);

    @Bean
    public WebServerFactoryCustomizer<TomcatServletWebServerFactory> mcpConnector(McpSettings settings) {
        return factory -> {
            if (!settings.enabled()) return;
            Connector connector = new Connector(TomcatServletWebServerFactory.DEFAULT_PROTOCOL);
            connector.setPort(settings.port());
            factory.addAdditionalConnectors(connector);
            log.info("MCP port {} open: MCP endpoint and OAuth token endpoints only", settings.port());
        };
    }
}
