package ai.octryx.capisco.banner;

import ai.octryx.capisco.i18n.service.ContentLanguages;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The banner rules without any database, so they can be read and tested on
 * their own: what a valid banner is, when it is live and who gets it.
 */
public final class BannerRules {

    private BannerRules() {
    }

    /** Maintenance first, then warning, then info; inside a kind the newest first. */
    public static final Comparator<PlatformBanner> SCREEN_ORDER = Comparator
            .comparing(PlatformBanner::getKind)
            .thenComparing(PlatformBanner::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()));

    // ------------------------------------------------------------------ Validation

    /**
     * Checks a request and returns its texts, cleaned: trimmed, empty languages
     * left out. Throws a 400 for the first problem found.
     */
    public static Map<String, BannerApi.Text> validate(BannerApi.BannerRequest request, ContentLanguages.Languages languages) {
        if (request == null) throw BannerException.invalid("Body is required");
        if (request.kind() == null)
            throw BannerException.invalid("kind is required (INFO, WARNING or MAINTENANCE)");
        if (request.startsAt() != null && request.endsAt() != null && !request.endsAt().isAfter(request.startsAt())) {
            throw BannerException.invalid("endsAt must be after startsAt");
        }
        if (request.linkUrl() != null && !request.linkUrl().isBlank() && !isSafeLink(request.linkUrl().trim())) {
            throw BannerException.invalid("linkUrl must start with https:// or /");
        }
        normalizeRoles(request.roles());

        Map<String, BannerApi.Text> texts = new LinkedHashMap<>();
        if (request.texts() != null) {
            List<String> unknown = ContentLanguages.unknownCodes(request.texts().keySet(), languages);
            if (!unknown.isEmpty())
                throw BannerException.invalid(
                        "Unknown or inactive language: " + String.join(", ", unknown));
            for (var entry : request.texts().entrySet()) {
                String title = trimToNull(entry.getValue() == null ? null : entry.getValue().title());
                String message = trimToNull(entry.getValue() == null ? null : entry.getValue().message());
                if (title == null && message == null) continue; // not translated (yet)
                if (title == null)
                    throw BannerException.invalid(
                            "Title is missing for language " + entry.getKey());
                if (title.length() > PlatformBannerText.MAX_TITLE)
                    throw BannerException.invalid(
                            "Title is longer than " + PlatformBannerText.MAX_TITLE + " characters");
                if (message != null && message.length() > PlatformBannerText.MAX_MESSAGE)
                    throw BannerException.invalid(
                            "Message is longer than "
                                    + PlatformBannerText.MAX_MESSAGE
                                    + " characters");
                texts.put(entry.getKey(), new BannerApi.Text(title, message));
            }
        }
        if (!texts.containsKey(languages.defaultCode())) {
            throw BannerException.invalid(
                    "A title in the default language ("
                            + languages.defaultCode()
                            + ") is required");
        }
        return texts;
    }

    /** A maintenance can never be closed - whatever the request says. */
    public static boolean effectiveDismissible(BannerKind kind, Boolean requested) {
        if (kind == BannerKind.MAINTENANCE) return false;
        return requested == null || requested;
    }

    /** https with a host, or a path inside the application ("/..." but not "//host"). */
    public static boolean isSafeLink(String url) {
        if (url.startsWith("/")) return !url.startsWith("//") && !url.contains("\\");
        try {
            URI uri = new URI(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** "role_user, Admin" -> [USER, ADMIN]. Throws on a name that is not a role name. */
    public static List<String> normalizeRoles(List<String> roles) {
        Set<String> out = new LinkedHashSet<>();
        if (roles != null) {
            for (String role : roles) {
                String r = normalizeRole(role);
                if (r == null) continue;
                if (!r.matches("[A-Z0-9_-]{1,64}"))
                    throw BannerException.invalid("Invalid role name: " + role);
                out.add(r);
            }
        }
        return new ArrayList<>(out);
    }

    // ------------------------------------------------------------------ Visibility

    /** Switched on and inside its time window. */
    public static boolean isLive(PlatformBanner banner, Instant now) {
        return "ACTIVE".equals(status(banner, now));
    }

    /** ACTIVE, SCHEDULED, EXPIRED or DISABLED - for the admin table. */
    public static String status(PlatformBanner banner, Instant now) {
        if (!banner.isEnabled()) return "DISABLED";
        if (banner.getStartsAt() != null && now.isBefore(banner.getStartsAt())) return "SCHEDULED";
        if (banner.getEndsAt() != null && !now.isBefore(banner.getEndsAt())) return "EXPIRED";
        return "ACTIVE";
    }

    /**
     * Does this banner address the user where they are right now (application, roles as audience, not permission)?
     * Whether the user may see the application at all is asked separately.
     */
    public static boolean addresses(PlatformBanner banner, Long currentApplicationId, Set<String> userRoles) {
        if (banner.getApplicationId() != null && !banner.getApplicationId().equals(currentApplicationId)) return false;
        List<String> wanted = splitRoles(banner.getRoles());
        if (wanted.isEmpty()) return true;
        for (String role : userRoles) if (wanted.contains(normalizeRole(role))) return true;
        return false;
    }

    public static List<String> splitRoles(String stored) {
        List<String> out = new ArrayList<>();
        if (stored == null) return out;
        for (String part : stored.split(",")) {
            String r = normalizeRole(part);
            if (r != null) out.add(r);
        }
        return out;
    }

    public static String joinRoles(List<String> roles) {
        return roles == null || roles.isEmpty() ? null : String.join(",", roles);
    }

    private static String normalizeRole(String role) {
        if (role == null || role.isBlank()) return null;
        String r = role.trim().toUpperCase(Locale.ROOT);
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
