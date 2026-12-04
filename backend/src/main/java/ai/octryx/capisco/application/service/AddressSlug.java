package ai.octryx.capisco.application.service;

import ai.octryx.capisco.application.model.Application;

/**
 * The address part of an application, the first segment of {@code /<application>/<page>} (shaped like slug.ts).
 * A maintained English address survives renames; the stored name is only the fallback.
 */
public final class AddressSlug {

    private AddressSlug() {
    }

    /** Lower case, umlauts spelled out, everything else one hyphen; {@code null} for nothing usable. */
    public static String clean(String text) {
        if (text == null) return null;
        String s = text.trim().toLowerCase()
                .replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return s.isEmpty() ? null : s;
    }

    /** The address an application answers to: the maintained one, else derived from its stored name. */
    public static String of(Application app) {
        if (app == null) return null;
        String own = clean(app.getSlug());
        return own != null ? own : clean(app.getName());
    }
}
