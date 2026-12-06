package ai.octryx.capisco.workspace;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * The look a workspace brings to the shell while it is open: accent, page background, header and sidebar colours (each
 * with an optional dark-mode twin, key + "Dark") and the mode the workspace prefers. Only hex colours are kept.
 */
public final class WorkspaceTheme {

    /** The colour tokens of a workspace theme; the shell maps them onto its CSS variables. */
    public static final List<String> COLOR_KEYS = List.of("accent", "pageBackground", "headerBackground", "headerText",
            "sidebarBackground", "sidebarText", "shellBorder", "navigationSurface", "navigationHover");
    private static final Pattern HEX = Pattern.compile("^#([0-9a-f]{3}|[0-9a-f]{6})$");
    private static final ObjectMapper JSON = new ObjectMapper();

    private WorkspaceTheme() {
    }

    /** The known tokens with valid values, colours as lower-case hex; mode only as "light" or "dark". */
    public static Map<String, String> clean(Map<String, ?> raw) {
        Map<String, String> out = new TreeMap<>();
        if (raw == null) return out;
        for (String key : COLOR_KEYS) {
            color(raw.get(key)).ifPresent(c -> out.put(key, c));
            color(raw.get(key + "Dark")).ifPresent(c -> out.put(key + "Dark", c));
        }
        Object mode = raw.get("mode");
        if ("dark".equals(mode) || "light".equals(mode)) out.put("mode", (String) mode);
        return out;
    }

    /** The stored text of a theme; null when nothing is set. */
    public static String write(Map<String, ?> raw) {
        Map<String, String> clean = clean(raw);
        try {
            return clean.isEmpty() ? null : JSON.writeValueAsString(clean);
        } catch (Exception e) {
            return null;
        }
    }

    /** A stored theme as a map (cleaned again); empty for nothing or unreadable text. */
    public static Map<String, String> read(String stored) {
        if (stored == null || stored.isBlank()) return new TreeMap<>();
        try {
            return clean(JSON.readValue(stored, new TypeReference<Map<String, Object>>() { }));
        } catch (Exception e) {
            return new TreeMap<>();
        }
    }

    private static Optional<String> color(Object value) {
        if (!(value instanceof String text)) return Optional.empty();
        String c = text.trim().toLowerCase(Locale.ROOT);
        if (!HEX.matcher(c).matches()) return Optional.empty();
        return Optional.of(c.length() == 4 ? "#" + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2) + c.charAt(3) + c.charAt(3) : c);
    }
}
