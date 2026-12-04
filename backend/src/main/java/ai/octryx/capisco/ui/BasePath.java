package ai.octryx.capisco.ui;

import java.util.List;

/**
 * Where the application lives in the URL space - "/" standalone, or a path
 * prefix such as "/capisco" when it runs behind a reverse proxy - and which
 * paths below it belong to the backend.
 */
public final class BasePath {

    /**
     * Path prefixes below the base path that belong to the backend: never an SPA fallback, never opened for the UI.
     * {@code BackendPrefixCoverageTest} fails when a controller is mapped outside this list.
     */
    public static final List<String> BACKEND_PREFIXES = List.of(
            "/api/", "/rest/", "/internal/", "/oauth2/", "/oauth/", "/.well-known/", "/module-ui/", "/actuator", "/error");

    private BasePath() {
    }

    /** "" for the root, otherwise "/a/b" - the form a servlet context path takes. */
    public static String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String p = raw.trim();
        if (p.isEmpty() || p.equals("/")) {
            return "";
        }
        if (!p.startsWith("/")) {
            p = "/" + p;
        }
        while (p.endsWith("/")) {
            p = p.substring(0, p.length() - 1);
        }
        if (!p.matches("(/[A-Za-z0-9_-]+)+")) {
            throw new IllegalStateException("APP_BASE_PATH must look like / or /prefix/ - got: " + raw);
        }
        return p;
    }

    /** True when the path (relative to the base path) belongs to the backend. */
    public static boolean isBackendPath(String pathWithinApplication) {
        for (String prefix : BACKEND_PREFIXES) {
            if (pathWithinApplication.startsWith(prefix)
                    || (prefix.endsWith("/") && pathWithinApplication.equals(prefix.substring(0, prefix.length() - 1)))) {
                return true;
            }
        }
        return false;
    }
}
