package ai.octryx.capisco.reports.brand;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** A logo of a report design, kept in the database like help images (PNG ≤ 1 MB, cleaned SVG ≤ 512 KB). */
@Entity
@Table(name = "report_brand_asset", indexes = @Index(name = "idx_report_brand_asset_profile", columnList = "profile_id"))
@Getter
@Setter
public class ReportBrandAsset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "uuid", nullable = false, unique = true, length = 36)
    private String uuid;

    @Column(name = "profile_id", nullable = false)
    private Long profileId;

    /** logo or logo2 */
    @Column(name = "slot", nullable = false, length = 10)
    private String slot;

    @Column(name = "content_type", nullable = false, length = 40)
    private String contentType;

    @Column(name = "bytes", nullable = false)
    private byte[] bytes;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

    @Column(name = "width")
    private Integer width;

    @Column(name = "height")
    private Integer height;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @PrePersist
    void beforeInsert() {
        if (uuid == null) uuid = UUID.randomUUID().toString();
        if (createdAt == null) createdAt = Instant.now();
    }
}
