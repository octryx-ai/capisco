package ai.octryx.capisco.banner;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * A message an administrator shows above the header of every user's screen:
 * an information, a warning or an announced maintenance.
 *
 * <p>The texts live in {@link PlatformBannerText}, one row per language, so a
 * newly added language needs no change here.
 */
@Entity
@Table(name = "platform_banner")
@Getter
@Setter
public class PlatformBanner {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "uuid", nullable = false, unique = true, length = 36)
    private String uuid;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 20)
    private BannerKind kind;

    /** Whether a user may close it. A maintenance banner never is. */
    @Column(name = "dismissible", nullable = false)
    private boolean dismissible;

    /** Null = from now on. */
    @Column(name = "starts_at")
    private Instant startsAt;

    /** Null = until switched off. */
    @Column(name = "ends_at")
    private Instant endsAt;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    /** Null = shown in every application. */
    @Column(name = "application_id")
    private Long applicationId;

    /** Comma separated role names; null or empty = every role. */
    @Column(name = "roles", length = 1000)
    private String roles;

    /** Optional "more" link, https or a path inside Capisco. */
    @Column(name = "link_url", length = 1000)
    private String linkUrl;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    /** Raised on every save; a save with an older revision is rejected (409). */
    @Column(name = "revision", nullable = false)
    private long revision;

    @PrePersist
    void beforeInsert() {
        if (uuid == null) uuid = UUID.randomUUID().toString();
        if (createdAt == null) createdAt = Instant.now();
    }
}
