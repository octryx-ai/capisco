package ai.octryx.capisco.i18n.model;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** The state of one translation. English is the source of every text; every other language is a translation of it. */
public final class TranslationStatus {

    public static final String SOURCE = "source";
    public static final String MACHINE = "machine";
    public static final String MANUAL = "manual";

    /** The source language of all texts. */
    public static final String SOURCE_LANGUAGE = "en";

    private TranslationStatus() { }

    /** sha256 (hex) of a text - the fingerprint of a source text. */
    public static String hash(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(text == null ? new byte[0] : text.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
