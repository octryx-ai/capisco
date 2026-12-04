package ai.octryx.capisco.mcp.oauth;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/** Redirect URI checks (loopback only) and redirect URL building for the MCP OAuth flow. */
final class McpOAuthRedirects {

    private McpOAuthRedirects() {
    }

    /** Clients run on the user's own machine: only loopback redirect URIs are accepted. */
    static boolean loopback(String uri) {
        try {
            URI u = URI.create(uri);
            String host = u.getHost();
            return "http".equals(u.getScheme()) && host != null && u.getUserInfo() == null && u.getFragment() == null
                    && (host.equals("localhost") || host.equals("127.0.0.1") || host.equals("[::1]") || host.equals("::1"));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    static boolean sameLoopback(String registered, String requested) {
        try {
            URI a = URI.create(registered), b = URI.create(requested);
            return loopback(requested) && a.getScheme().equals(b.getScheme()) && a.getHost().equals(b.getHost())
                    && String.valueOf(a.getRawPath()).equals(String.valueOf(b.getRawPath()))
                    && String.valueOf(a.getRawQuery()).equals(String.valueOf(b.getRawQuery()));
        } catch (RuntimeException e) {
            return false;
        }
    }

    static String redirect(String base, Map<String, String> params) {
        StringBuilder out = new StringBuilder(base).append(base.contains("?") ? '&' : '?');
        Map<String, String> ordered = new LinkedHashMap<>(params);
        ordered.values().removeIf(String::isEmpty);
        ordered.forEach((k, v) -> out.append(k).append('=').append(URLEncoder.encode(v, StandardCharsets.UTF_8)).append('&'));
        return out.substring(0, out.length() - 1);
    }
}
