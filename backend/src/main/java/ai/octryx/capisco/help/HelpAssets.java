package ai.octryx.capisco.help;

import java.util.Set;

/**
 * Which images a help page may contain, judged by their first bytes - the
 * file name and the type the browser claims are only hints.
 * No SVG: it is a document that can carry script, not a picture.
 */
public final class HelpAssets {

    public static final long MAX_BYTES = 2L * 1024 * 1024;
    public static final Set<String> TYPES = Set.of("image/png", "image/jpeg", "image/webp", "image/gif");

    private HelpAssets() {
    }

    /** The image type the bytes really are, or null if they are none of the allowed ones. */
    public static String detect(byte[] b) {
        if (b == null) return null;
        if (startsWith(b, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) return "image/png";
        if (startsWith(b, 0, 0xFF, 0xD8, 0xFF)) return "image/jpeg";
        if (startsWith(b, 0, 'G', 'I', 'F', '8', '7', 'a') || startsWith(b, 0, 'G', 'I', 'F', '8', '9', 'a')) return "image/gif";
        if (startsWith(b, 0, 'R', 'I', 'F', 'F') && startsWith(b, 8, 'W', 'E', 'B', 'P')) return "image/webp";
        return null;
    }

    /**
     * Checks an upload and returns its real type; throws a 400 otherwise.
     * The claimed type must be allowed and match the content ("image/jpg" counts as jpeg).
     */
    public static String check(byte[] bytes, String claimedType) {
        if (bytes == null || bytes.length == 0) throw HelpException.invalid("The file is empty");
        if (bytes.length > MAX_BYTES) throw HelpException.invalid("Images may be at most 2 MB");
        String claimed = claimedType == null ? "" : claimedType.trim().toLowerCase(java.util.Locale.ROOT);
        if (claimed.equals("image/jpg")) claimed = "image/jpeg";
        if (!TYPES.contains(claimed)) throw HelpException.invalid("Only PNG, JPEG, WebP or GIF images are allowed");
        String real = detect(bytes);
        if (!claimed.equals(real)) throw HelpException.invalid("The file content is not a " + claimed + " image");
        return real;
    }

    private static boolean startsWith(byte[] b, int offset, int... expected) {
        if (b.length < offset + expected.length) return false;
        for (int i = 0; i < expected.length; i++) {
            if ((b[offset + i] & 0xFF) != expected[i]) return false;
        }
        return true;
    }
}
