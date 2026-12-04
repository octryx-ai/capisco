package ai.octryx.capisco.reports.render;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Everything a render session may call - the print view of its own page and the
 * texts it needs, nothing else. Paths are relative to the base path.
 */
public final class ReportRenderScope {

    public static final String SESSION_PATH = "/api/reports/render/session";
    private static final Pattern PAGE_CALL = Pattern.compile("/api/appbuilder/v2/pages/(\\d{1,18})/(layout|run|chart)");
    private static final Pattern TRANSLATIONS = Pattern.compile("/api/translations/[A-Za-z]{2,3}(-[A-Za-z]{2})?");
    private static final Pattern ICONS = Pattern.compile("/api/appbuilder/icons(/[A-Za-z0-9._\\-/]*)?");

    private ReportRenderScope() {
    }

    /**
     * @param published the value of the query parameter "published" (layout only)
     */
    public static boolean allows(String method, String path, String published, long pageId) {
        if (path == null || method == null) return false;
        if (path.contains("..") || path.contains("//")) return false;
        switch (method) {
            case "GET" -> {
                if (path.equals("/api/reports/render/context") || path.equals("/api/languages/active")) return true;
                // read-only look and labels: the active theme (chart palette) and the mapping lists (zone names etc.)
                if (path.equals("/api/appbuilder/theme/active") || path.equals("/api/appbuilder/mapping-lists/batch")) return true;
                if (TRANSLATIONS.matcher(path).matches() || ICONS.matcher(path).matches()) return true;
                Matcher m = PAGE_CALL.matcher(path);
                return m.matches() && m.group(2).equals("layout") && Long.parseLong(m.group(1)) == pageId
                        && "true".equals(published);
            }
            case "POST" -> {
                if (path.equals("/api/reports/render/status")) return true;
                Matcher m = PAGE_CALL.matcher(path);
                return m.matches() && !m.group(2).equals("layout") && Long.parseLong(m.group(1)) == pageId;
            }
            default -> {
                return false;
            }
        }
    }

    /** A page-data call whose body carries page values the server overrides with the ticket's. */
    public static boolean carriesValues(String method, String path) {
        if (!"POST".equals(method)) return false;
        Matcher m = PAGE_CALL.matcher(path);
        return m.matches() && !m.group(2).equals("layout");
    }
}
