package ai.octryx.capisco.workspace;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** Validation of a workspace as an admin sends it. Pure, so it is tested without a database. */
public final class AppWorkspaceRules {
    /**
     * Quick-pick palette, kept in step with WORKSPACE_COLORS in the frontend; any other hex colour
     * is allowed too.
     */
    public static final List<String> COLORS =
            List.of("#43539c", "#2f736d", "#316989", "#8a6725", "#70478c", "#3d7440", "#475569");

    public static final String ADMIN_KEY = "administration";
    private static final Pattern KEY = Pattern.compile("^[a-z0-9][a-z0-9-]{1,39}$");
    private static final Pattern HEX = Pattern.compile("^#([0-9a-f]{3}|[0-9a-f]{6})$");
    private static final Pattern ICON = Pattern.compile("^[A-Za-z][A-Za-z0-9]{0,39}$");
    /** An address inside the application: one leading slash, no scheme, host or whitespace. */
    private static final Pattern START_PATH = Pattern.compile("^/(?![/\\\\])\\S{0,254}$");

    private AppWorkspaceRules() {}

    /** {@code builders} and {@code owners}: user names; null keeps the stored ones. */
    public record Input(String key, String name, String description, String icon, String color, Integer sortOrder,
                        List<Long> applicationIds, String startPath, List<String> builders, List<String> owners) {
        public Input(String key, String name, String description, String icon, String color, Integer sortOrder,
                     List<Long> applicationIds, String startPath) {
            this(key, name, description, icon, color, sortOrder, applicationIds, startPath, null, null);
        }
    }

    /** Problems in plain words; empty when the input is fine. */
    public static List<String> problems(Input in, Set<Long> knownApplicationIds) {
        List<String> out = new ArrayList<>();
        if (in == null) { out.add("Workspace is missing"); return out; }
        if (in.key() == null || !KEY.matcher(in.key()).matches())
            out.add(
                    "Key: 2-40 characters, lower-case letters, digits and hyphens, starting with a"
                        + " letter or digit");
        if (in.name() == null || in.name().isBlank() || in.name().length() > 80)
            out.add("Name: 1-80 characters");
        if (in.description() != null && in.description().length() > 500)
            out.add("Description: at most 500 characters");
        if (in.icon() == null || !ICON.matcher(in.icon()).matches())
            out.add("Icon: the name of an icon from the icon library, e.g. ShieldAlert");
        if (normalizeColor(in.color()) == null)
            out.add("Colour: a hex colour such as #43539c or #4a9");
        if (in.sortOrder() != null && (in.sortOrder() < 0 || in.sortOrder() > 10000))
            out.add("Order: 0-10000");
        if (normalizeStartPath(in.startPath()) == null && in.startPath() != null && !in.startPath().isBlank())
            out.add("Start path: an address inside the application starting with /, e.g. /appbuilder/12/view");
        if (in.applicationIds() != null) {
            if (in.applicationIds().size() > 200) out.add("At most 200 applications per workspace");
            if (in.applicationIds().stream()
                    .anyMatch(id -> id == null || !knownApplicationIds.contains(id)))
                out.add("Unknown application in the list");
            if (in.applicationIds().stream().distinct().count() != in.applicationIds().size())
                out.add("An application is listed twice");
        }
        if (badNames(in.builders())) out.add("Builders: user names of at most 255 characters");
        if (badNames(in.owners())) out.add("Owners: user names of at most 255 characters");
        return out;
    }

    private static boolean badNames(List<String> names) {
        return names != null && names.stream().anyMatch(n -> n == null || n.isBlank() || n.length() > 255);
    }

    /** The trimmed start path when it is a valid address inside the application, otherwise null (also for blank). */
    public static String normalizeStartPath(String path) {
        if (path == null) return null;
        String p = path.trim();
        return START_PATH.matcher(p).matches() ? p : null;
    }

    /** Lower-case {@code #rrggbb} for a valid {@code #rgb} or {@code #rrggbb} colour, otherwise null. */
    public static String normalizeColor(String color) {
        if (color == null) return null;
        String c = color.trim().toLowerCase(Locale.ROOT);
        if (!HEX.matcher(c).matches()) return null;
        if (c.length() == 4)
            c =
                    "#"
                            + c.charAt(1)
                            + c.charAt(1)
                            + c.charAt(2)
                            + c.charAt(2)
                            + c.charAt(3)
                            + c.charAt(3);
        return c;
    }
}
