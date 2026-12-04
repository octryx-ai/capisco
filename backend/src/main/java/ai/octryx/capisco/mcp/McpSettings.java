package ai.octryx.capisco.mcp;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * The MCP server for administrators, off unless enabled; it opens its own port for the MCP and browserless OAuth endpoints.
 * Only Capisco-issued MCP tokens count there; sign-in and consent run under {@code app.public-url}.
 */
@Component
public class McpSettings {

    /** Paths on the MCP port, relative to the context path. */
    public static final String MCP_PATH = "/api/mcp";
    public static final String RESOURCE_METADATA = "/.well-known/oauth-protected-resource";
    public static final String SERVER_METADATA = "/.well-known/oauth-authorization-server";
    public static final String REGISTER_PATH = "/oauth/register";
    public static final String TOKEN_PATH = "/oauth/token";
    public static final String REVOKE_PATH = "/oauth/revoke";
    /** GET on the MCP port: parks the request and sends the browser to the consent page on the public URL (survives login proxies). */
    public static final String AUTHORIZE_PATH = "/oauth/authorize";
    public static final List<String> PUBLIC_PATHS = List.of(REGISTER_PATH, TOKEN_PATH, REVOKE_PATH);
    public static final String ACCESS_PREFIX = "cmcp_";
    public static final String REFRESH_PREFIX = "cmcr_";
    public static final String SCOPE = "capisco:mcp";

    private final boolean enabled;
    private final int port;
    private final String publicUrl;
    private final String appUrl;
    private final int accessTtlSeconds;
    private final int refreshTtlDays;
    private final String instanceName;

    public McpSettings(@Value("${app.mcp.enabled:false}") boolean enabled,
                       @Value("${app.mcp.port:8083}") int port,
                       @Value("${app.mcp.public-url:http://localhost:8083}") String publicUrl,
                       @Value("${app.public-url:http://localhost:8081}") String appUrl,
                       @Value("${app.mcp.access-ttl-seconds:3600}") int accessTtlSeconds,
                       @Value("${app.mcp.refresh-ttl-days:30}") int refreshTtlDays,
                       @Value("${app.mcp.instance-name:}") String instanceName) {
        if (enabled && (port < 1024 || port > 65535)) throw new IllegalStateException("app.mcp.port must be between 1024 and 65535");
        if (accessTtlSeconds < 60 || accessTtlSeconds > 86400) throw new IllegalStateException("app.mcp.access-ttl-seconds must be 60..86400");
        if (refreshTtlDays < 1 || refreshTtlDays > 90) throw new IllegalStateException("app.mcp.refresh-ttl-days must be 1..90");
        this.enabled = enabled;
        this.port = port;
        this.publicUrl = trim(publicUrl);
        this.appUrl = trim(appUrl);
        this.accessTtlSeconds = accessTtlSeconds;
        this.refreshTtlDays = refreshTtlDays;
        // Several installations can be connected at once: the name tells the user and the model which one this is.
        this.instanceName = instanceName == null || instanceName.isBlank() ? java.net.URI.create(this.publicUrl).getHost() : instanceName.strip();
    }

    private static String trim(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    public boolean enabled() { return enabled; }
    public int port() { return port; }
    /** Base URL of the MCP port as clients see it; also the OAuth issuer. */
    public String publicUrl() { return publicUrl; }
    /** Public base URL of this installation as browsers reach it ({@code app.public-url}, env {@code APP_PUBLIC_URL}): sign-in, consent, page links. */
    public String appUrl() { return appUrl; }
    public String resource() { return publicUrl + MCP_PATH; }
    public String authorizeUrl() { return publicUrl + AUTHORIZE_PATH; }
    /** The consent page under the public URL; it receives only a short request id. */
    public String consentUrl() { return appUrl + "/mcp/authorize"; }
    public int accessTtlSeconds() { return accessTtlSeconds; }
    public int refreshTtlDays() { return refreshTtlDays; }
    /** Which installation this is (e.g. "production"); shown on the consent page, in capisco_info and the server info. */
    public String instanceName() { return instanceName; }
}
