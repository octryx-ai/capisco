package ai.octryx.capisco.moduleapi.admin;

import java.util.List;

/**
 * What a button did. {@code redirectUrl} sends the browser to an external page (e.g. an authorisation); a
 * {@code preview} is plain text shown as written; {@code details} are extra lines such as found folders. HTML renders in an isolated preview.
 */
public record ActionResult(boolean ok, String message, String redirectUrl, String preview, List<String> details, String html) {

    public ActionResult(boolean ok, String message, String redirectUrl, String preview, List<String> details) {
        this(ok, message, redirectUrl, preview, details, null);
    }

    public ActionResult {
        details = details == null ? List.of() : List.copyOf(details);
    }

    public static ActionResult done(String message) {
        return new ActionResult(true, message, null, null, List.of());
    }

    public static ActionResult failed(String message) {
        return new ActionResult(false, message, null, null, List.of());
    }

    public static ActionResult redirect(String url) {
        return new ActionResult(true, null, url, null, List.of());
    }
}
