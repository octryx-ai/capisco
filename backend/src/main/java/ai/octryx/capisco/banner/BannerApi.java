package ai.octryx.capisco.banner;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * The JSON shapes of the banner endpoints, in one place so the frontend
 * contract can be read at a glance.
 */
public final class BannerApi {

    private BannerApi() {
    }

    /** One language of a banner as an administrator writes it. */
    public record Text(String title, String message) {}

    /** Body of POST and PUT /api/admin/banners. revision is only read on PUT. */
    public record BannerRequest(
            BannerKind kind,
            Boolean dismissible,
            Instant startsAt,
            Instant endsAt,
            Boolean enabled,
            Long applicationId,
            List<String> roles,
            String linkUrl,
            Map<String, Text> texts,
            Long revision) {}

    /** A banner in the administration. */
    public record BannerView(
            String uuid,
            BannerKind kind,
            boolean dismissible,
            Instant startsAt,
            Instant endsAt,
            boolean enabled,
            Long applicationId,
            List<String> roles,
            String linkUrl,
            Map<String, Text> texts,
            String status,
            long dismissalCount,
            long revision,
            Instant createdAt,
            String createdBy,
            Instant updatedAt,
            String updatedBy) {}

    /** A banner as a user sees it: one language, already chosen. */
    public record ActiveBanner(
            String uuid,
            BannerKind kind,
            boolean dismissible,
            String title,
            String message,
            String linkUrl,
            Instant endsAt,
            boolean fallback) {}
}
