package ai.octryx.capisco.conversation.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.Locale;

/**
 * Makes the public reference of a conversation: a prefix and eight random characters without look-alikes, e.g.
 * {@code C-7KQ2M4XD}. Opaque on purpose, so a reference reveals neither counts nor order.
 */
@Component
public class ConversationReferences {

    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int LENGTH = 8;

    private final SecureRandom random = new SecureRandom();
    private final String prefix;

    public ConversationReferences(@Value("${app.conversations.reference-prefix:C}") String prefix) {
        String clean = prefix == null ? "" : prefix.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        this.prefix = clean.isEmpty() ? "C" : clean.substring(0, Math.min(clean.length(), 8));
    }

    public String next() {
        StringBuilder out = new StringBuilder(prefix).append('-');
        for (int i = 0; i < LENGTH; i++) out.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return out.toString();
    }

    /** Upper case and trimmed; null for text that cannot be a reference. */
    public static String normal(String reference) {
        if (reference == null) return null;
        String clean = reference.trim().toUpperCase(Locale.ROOT);
        return clean.matches("[A-Z0-9]{1,8}-[A-Z0-9]{4,20}") ? clean : null;
    }
}
