package ai.octryx.capisco.banner;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * "This user closed this banner." Editing the banner keeps these rows, so only the administrator's "show again" makes
 * it reappear.
 */
@Entity
@Table(name = "platform_banner_dismissal",
        uniqueConstraints = @UniqueConstraint(name = "uq_platform_banner_dismissal", columnNames = {"banner_id", "username"}))
@Getter
@Setter
public class PlatformBannerDismissal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "banner_id", nullable = false)
    private Long bannerId;

    @Column(name = "username", nullable = false, length = 255)
    private String username;

    @Column(name = "dismissed_at", nullable = false)
    private Instant dismissedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    @Column(name = "revision", nullable = false)
    private long revision;

    @PrePersist
    void beforeInsert() {
        if (dismissedAt == null) dismissedAt = Instant.now();
        if (createdAt == null) createdAt = dismissedAt;
        if (createdBy == null) createdBy = username;
    }
}
