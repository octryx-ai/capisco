package ai.octryx.capisco.notification;

/**
 * Where a notification points, validated on the server so it can only lead inside the application.
 * Exactly one leading slash, no scheme, no protocol-relative form; there is no allow-list of outside hosts.
 */
public final class NotificationLink {

    private NotificationLink() {
    }

    /**
     * Is this a path inside the application?
     *
     * <p>The backslash is checked along with the slash on purpose: browsers
     * read {@code /\host} the way they read {@code //host}, so a rule that
     * only knows the slash lets exactly the case through that it exists for.
     */
    public static boolean isValid(String link) {
        if (link == null) {
            return false;
        }
        String trimmed = link.trim();
        if (trimmed.isEmpty() || !trimmed.startsWith("/")) {
            return false;
        }
        if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
            return false;
        }
        return !trimmed.contains("://");
    }

    /**
     * The same check as a demand.
     *
     * @return the trimmed link
     * @throws IllegalArgumentException when the link leaves the application
     */
    public static String require(String link) {
        if (!isValid(link)) {
            throw new IllegalArgumentException(
                    "A notification link has to be a path inside the application: one leading '/',"
                    + " no scheme and no protocol-relative form. Refused: " + link);
        }
        return link.trim();
    }
}
