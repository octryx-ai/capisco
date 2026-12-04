package ai.octryx.capisco.privacy;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * The masking formats, pure functions of (type, value, key); a mask that is already a mask stays as it is.
 * Every mask ends with a tag from an HMAC of the canonical value under a server key, so equal values stay comparable.
 */
public final class PiiMasker {

    /** The end of every mask: blank, '#', four characters of base32. */
    public static final Pattern MASKED = Pattern.compile(".* #[a-z2-7]{4}\\z", Pattern.DOTALL);

    private static final String B32 = "abcdefghijklmnopqrstuvwxyz234567";
    private static final Pattern IPV4 = Pattern.compile("(\\d{1,3})\\.(\\d{1,3})\\.\\d{1,3}\\.\\d{1,3}");
    private static final Pattern IBAN = Pattern.compile("[A-Z]{2}\\d{2}[A-Z0-9]{8,30}");

    private final byte[] key;

    public PiiMasker(byte[] key) {
        if (key == null || key.length < 16) {
            throw new IllegalArgumentException("The masking key must have at least 16 bytes");
        }
        this.key = key.clone();
    }

    /** A key derived from a secret text (the configured masking key, or the JWT secret as fallback). */
    public static PiiMasker fromSecret(String secret) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(("capisco-pii-mask|" + secret).getBytes(StandardCharsets.UTF_8));
            return new PiiMasker(digest);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean isMasked(Object value) {
        return value instanceof String s && MASKED.matcher(s).matches();
    }

    /** The mask of a value: null stays null, empty text stays empty, anything else is masked through its text form. */
    public Object mask(MaskType type, Object value) {
        if (value == null) {
            return null;
        }
        String text = String.valueOf(value);
        if (text.isEmpty() || (value instanceof String && isMasked(text))) {
            return text;
        }
        String visible = switch (type == null ? MaskType.FULL : type) {
            case PHONE -> phone(text);
            case EMAIL -> email(text);
            case PAN -> pan(text);
            case ACCOUNT -> account(text);
            case NAME -> name(text);
            case IP -> ip(text);
            case ADDRESS -> address(text);
            case PARTIAL -> partial(text);
            case FULL -> "***";
        };
        return visible + " #" + tag(text);
    }

    /** Four base32 characters of HMAC-SHA256(key, canonical value). */
    public String tag(String text) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] h = mac.doFinal(canonical(text).getBytes(StandardCharsets.UTF_8));
            int bits = ((h[0] & 0xff) << 12) | ((h[1] & 0xff) << 4) | ((h[2] & 0xff) >>> 4);
            StringBuilder out = new StringBuilder(4);
            for (int i = 3; i >= 0; i--) {
                out.append(B32.charAt((bits >>> (5 * i)) & 31));
            }
            return out.toString();
        } catch (Exception e) {
            throw new IllegalStateException("HMAC not available", e);
        }
    }

    static String canonical(String text) {
        return text.trim().toLowerCase(Locale.ROOT).replaceAll("[\\s\\-]", "");
    }

    private static String digits(String text) {
        return text.replaceAll("\\D", "");
    }

    static String phone(String text) {
        String t = text.trim();
        String d = digits(t);
        boolean international = t.startsWith("+") || d.startsWith("00");
        if (d.startsWith("00")) {
            d = d.substring(2);
        }
        if (d.length() < 6) {
            return "***";
        }
        String head = international ? "+" + d.substring(0, 2) : d.substring(0, 2);
        return head + " *** ** " + d.substring(d.length() - 2);
    }

    static String email(String text) {
        String t = text.trim();
        int at = t.lastIndexOf('@');
        if (at <= 0 || at == t.length() - 1) {
            return partial(t);
        }
        return t.charAt(0) + "***@" + t.substring(at + 1).toLowerCase(Locale.ROOT);
    }

    static String pan(String text) {
        String d = digits(text);
        if (d.length() < 12 || d.length() > 19) {
            return partial(text);
        }
        String shown = d.substring(0, 6) + "*".repeat(d.length() - 10) + d.substring(d.length() - 4);
        return groups(shown, 4);
    }

    static String account(String text) {
        String a = text.replaceAll("[\\s\\-]", "").toUpperCase(Locale.ROOT);
        if (a.length() < 6) {
            return "***";
        }
        if (IBAN.matcher(a).matches()) {
            return a.substring(0, 4) + " **** " + a.substring(a.length() - 4);
        }
        return "**** " + a.substring(a.length() - 4);
    }

    static String name(String text) {
        StringBuilder out = new StringBuilder();
        for (String part : text.trim().split("[\\s,]+")) {
            if (part.isEmpty()) {
                continue;
            }
            int cp = part.codePointAt(0);
            if (!Character.isLetter(cp)) {
                continue;
            }
            if (!out.isEmpty()) {
                out.append(' ');
            }
            out.appendCodePoint(Character.toUpperCase(cp)).append('.');
        }
        return out.isEmpty() ? "***" : out.toString();
    }

    static String ip(String text) {
        String t = text.trim();
        var v4 = IPV4.matcher(t);
        if (v4.matches()) {
            return v4.group(1) + "." + v4.group(2) + ".*.*";
        }
        if (t.indexOf(':') > 0 && t.matches("[0-9A-Fa-f:.]+")) {
            String[] g = t.split(":", -1);
            return g[0].toLowerCase(Locale.ROOT) + ":" + (g.length > 1 ? g[1].toLowerCase(Locale.ROOT) : "") + ":*:*";
        }
        return partial(t);
    }

    static String address(String text) {
        String t = text.trim();
        int cp = t.isEmpty() ? 0 : t.codePointAt(0);
        return Character.isLetterOrDigit(cp) ? new String(Character.toChars(cp)) + "***" : "***";
    }

    /** First and last two characters for 8 and more, otherwise the first one; the length is never shown. */
    static String partial(String text) {
        String t = text.trim();
        int n = t.codePointCount(0, t.length());
        if (n >= 8) {
            int head = t.offsetByCodePoints(0, 2);
            int tail = t.offsetByCodePoints(t.length(), -2);
            return t.substring(0, head) + "****" + t.substring(tail);
        }
        if (n >= 3) {
            return t.substring(0, t.offsetByCodePoints(0, 1)) + "****";
        }
        return "***";
    }

    private static String groups(String s, int size) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i += size) {
            if (i > 0) {
                out.append(' ');
            }
            out.append(s, i, Math.min(s.length(), i + size));
        }
        return out.toString();
    }
}
