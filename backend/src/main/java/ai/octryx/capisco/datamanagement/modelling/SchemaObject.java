package ai.octryx.capisco.datamanagement.modelling;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * One thing in a schema, and the hash of how it is defined. The hash is what makes "are we the
 * same?" answerable at all.
 */
public record SchemaObject(String kind, String name, String definition, String hash,
                           Map<String, Object> facts) {

    public static final String TABLE = "TABLE";
    public static final String COLUMN = "COLUMN";
    public static final String CONSTRAINT = "CONSTRAINT";
    public static final String INDEX = "INDEX";
    public static final String FUNCTION = "FUNCTION";
    public static final String TRIGGER = "TRIGGER";
    public static final String SEQUENCE = "SEQUENCE";
    public static final String PARTITION = "PARTITION";
    /** A type the schema defines itself: a DOMAIN, an ENUM, a composite. */
    public static final String TYPE = "TYPE";

    public static SchemaObject of(String kind, String name, String definition,
                                  Map<String, Object> facts) {
        String normalised = normalise(definition);
        return new SchemaObject(kind, name, definition, sha256(normalised),
                facts == null ? Map.of() : facts);
    }

    /** How an object is addressed across environments and against a model. */
    public String key() {
        return kind + ":" + name.toLowerCase(Locale.ROOT);
    }

    /** What the hash is taken over. Whitespace is collapsed and the text lower-cased before hashing. */
    static String normalise(String definition) {
        if (definition == null) {
            return "";
        }
        return definition.replaceAll("\\s+", " ").trim().toLowerCase(Locale.ROOT);
    }

    public static String sha256(String text) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] out = digest.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(64);
            for (byte b : out) {
                hex.append(Character.forDigit((b >> 4) & 0xF, 16))
                   .append(Character.forDigit(b & 0xF, 16));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    /** Facts, in the order a reader wants them. */
    public static Map<String, Object> facts(Object... pairs) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            if (pairs[i + 1] != null) {
                out.put(String.valueOf(pairs[i]), pairs[i + 1]);
            }
        }
        return out;
    }
}
