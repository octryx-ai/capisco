package ai.octryx.capisco.blob;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Set;

/**
 * Turns a client's file name into a safe one: the last path segment only, NFC, no control or reserved characters, no
 * leading dots, at most 150 characters with the extension kept.
 */
public final class BlobFileNames {

    private static final int MAX = 150;
    private static final Set<String> RESERVED = Set.of("CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4",
            "LPT1", "LPT2", "LPT3");

    private BlobFileNames() {
    }

    public static String normalise(String original) {
        if (original == null) return "file";
        String name = Normalizer.normalize(original, Normalizer.Form.NFC).replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1);
        name = name.replaceAll("[\\p{Cntrl}\\p{Cf}<>:\"|?*]", "").replaceAll("\\s+", " ").strip();
        name = name.replaceAll("^[.\\s]+", "").replaceAll("[.\\s]+$", "");
        if (name.isEmpty()) return "file";
        String base = name.contains(".") ? name.substring(0, name.indexOf('.')) : name;
        if (RESERVED.contains(base.toUpperCase(Locale.ROOT))) name = "_" + name;
        if (name.length() <= MAX) return name;
        int dot = name.lastIndexOf('.');
        String extension = dot > 0 && name.length() - dot <= 12 ? name.substring(dot) : "";
        return name.substring(0, MAX - extension.length()).strip() + extension;
    }

    /** The lower-case extension without the dot; empty when there is none. */
    public static String extension(String name) {
        int dot = name == null ? -1 : name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
