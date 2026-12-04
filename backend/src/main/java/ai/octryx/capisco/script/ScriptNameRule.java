package ai.octryx.capisco.script;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A script name has no extension or ends in {@code .js}; a trailing segment counts as extension only when it
 * starts with a letter. Applied on create and rename, so legacy names keep saving.
 */
public final class ScriptNameRule {

    private static final Pattern EXTENSION = Pattern.compile("\\.([A-Za-z][A-Za-z0-9]{0,9})$");

    private ScriptNameRule() {
    }

    /** True when the name has no extension or ends in {@code .js}. Null or blank is not judged here. */
    public static boolean isJavaScriptName(String name) {
        return violation(name) == null;
    }

    /** The reason the name is refused, or {@code null} when it is fine. */
    public static String violation(String name) {
        if (name == null) {
            return null;
        }
        Matcher m = EXTENSION.matcher(name.trim());
        if (!m.find()) {
            return null;
        }
        String ext = m.group(1).toLowerCase(Locale.ROOT);
        if ("js".equals(ext)) {
            return null;
        }
        return "Script names must not end in '." + ext + "': scripts run as JavaScript in the server sandbox. "
                + "Use a name without an extension or ending in '.js'.";
    }

    /** Throws {@link IllegalArgumentException} (mapped to 400 with the message) when the name is refused. */
    public static void check(String name) {
        String reason = violation(name);
        if (reason != null) {
            throw new IllegalArgumentException(reason);
        }
    }
}
