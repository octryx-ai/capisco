package ai.octryx.capisco.banner;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** Title and message of a banner in one language (code from the table languages). */
@Entity
@Table(name = "platform_banner_text",
        uniqueConstraints = @UniqueConstraint(name = "uq_platform_banner_text", columnNames = {"banner_id", "language_code"}))
@Getter
@Setter
public class PlatformBannerText {

    public static final int MAX_TITLE = 120;
    public static final int MAX_MESSAGE = 500;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "banner_id", nullable = false)
    private Long bannerId;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(name = "title", nullable = false, length = MAX_TITLE)
    private String title;

    /** Plain text - the frontend never renders it as HTML. */
    @Column(name = "message", length = MAX_MESSAGE)
    private String message;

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
        if (createdAt == null) createdAt = Instant.now();
    }
}
