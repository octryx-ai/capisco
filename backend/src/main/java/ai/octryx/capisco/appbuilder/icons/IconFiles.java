package ai.octryx.capisco.appbuilder.icons;

import ai.octryx.capisco.security.SvgAllowList;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * What the icon library accepts: a key, and a small picture judged by its content, not by name or claimed type.
 * PNG, WebP, JPEG and GIF are recognised by their first bytes; an SVG is parsed and rebuilt by {@link SvgAllowList}.
 */
public final class IconFiles {

    public static final int MAX_BYTES = 200 * 1024;
    public static final Pattern KEY = Pattern.compile("^[a-z0-9][a-z0-9._-]{0,63}$");

    /** An accepted picture: its real type and the bytes to store. */
    public record Picture(String type, byte[] bytes) {
    }

    private IconFiles() {
    }

    /** The key as stored (trimmed, lowercase); IllegalArgumentException when it is none. */
    public static String key(String raw) {
        String key = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (!KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("An icon key is 1-64 lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.");
        }
        return key;
    }

    /** The SHA-256 of stored bytes as lowercase hex. */
    public static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The picture to store (PNG, WebP, JPEG, GIF, or a cleaned SVG); IllegalArgumentException otherwise. */
    public static Picture check(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new IllegalArgumentException("The file is empty.");
        }
        if (bytes.length > MAX_BYTES) {
            throw new IllegalArgumentException("An icon may be at most " + (MAX_BYTES / 1024) + " KB.");
        }
        String raster = raster(bytes);
        if (raster != null) {
            return new Picture(raster, bytes);
        }
        String text = new String(bytes, StandardCharsets.UTF_8);
        String start = text.stripLeading();
        if (start.startsWith("\uFEFF")) {
            start = start.substring(1).stripLeading();
        }
        boolean svg = (start.startsWith("<svg") || start.startsWith("<?xml") || start.startsWith("<!--"))
                && text.toLowerCase(Locale.ROOT).contains("<svg");
        if (!svg) {
            throw new IllegalArgumentException("Only SVG, PNG, WebP, JPEG or GIF pictures are accepted.");
        }
        String clean;
        try {
            clean = SvgAllowList.clean(text);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("The SVG cannot be used: " + e.getMessage());
        }
        return new Picture("image/svg+xml", clean.getBytes(StandardCharsets.UTF_8));
    }

    static String raster(byte[] b) {
        if (startsWith(b, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) return "image/png";
        if (startsWith(b, 0, 0xFF, 0xD8, 0xFF)) return "image/jpeg";
        if (startsWith(b, 0, 'G', 'I', 'F', '8', '7', 'a') || startsWith(b, 0, 'G', 'I', 'F', '8', '9', 'a')) return "image/gif";
        if (startsWith(b, 0, 'R', 'I', 'F', 'F') && startsWith(b, 8, 'W', 'E', 'B', 'P')) return "image/webp";
        return null;
    }

    private static boolean startsWith(byte[] b, int offset, int... expected) {
        if (b.length < offset + expected.length) return false;
        for (int i = 0; i < expected.length; i++) {
            if ((b[offset + i] & 0xFF) != expected[i]) return false;
        }
        return true;
    }
}
