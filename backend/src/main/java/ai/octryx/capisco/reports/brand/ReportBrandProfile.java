package ai.octryx.capisco.reports.brand;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * A report design ("Report-Design", the documentation section 4): logos, colours, fonts, footer texts. tenant_id
 * null = the global default (exactly one, enforced by the service); otherwise at most one per tenant.
 */
@Entity
@Table(name = "report_brand_profile", uniqueConstraints = @UniqueConstraint(name = "uq_report_brand_tenant", columnNames = "tenant_id"))
@Getter
@Setter
public class ReportBrandProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "uuid", nullable = false, unique = true, length = 36)
    private String uuid;

    @Column(name = "name", nullable = false, length = 80)
    private String name;

    @Column(name = "tenant_id")
    private Long tenantId;

    /** JSON object of colour tokens (primary, text, heading, accent, surface, border, chartPalette[]). */
    @Column(name = "colors_json", columnDefinition = "TEXT")
    private String colorsJson;

    @Column(name = "font", length = 40)
    private String font;

    @Column(name = "heading_font", length = 40)
    private String headingFont;

    /** JSON object language -> text. */
    @Column(name = "footer_text_json", columnDefinition = "TEXT")
    private String footerTextJson;

    /** JSON object language -> text. */
    @Column(name = "confidentiality_text_json", columnDefinition = "TEXT")
    private String confidentialityTextJson;

    @Column(name = "logo_asset_uuid", length = 36)
    private String logoAssetUuid;

    @Column(name = "logo2_asset_uuid", length = 36)
    private String logo2AssetUuid;

    @Column(name = "revision", nullable = false)
    private long revision;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    @PrePersist
    void beforeInsert() {
        if (uuid == null) uuid = UUID.randomUUID().toString();
        if (createdAt == null) createdAt = Instant.now();
    }

    public boolean isDefaultProfile() {
        return tenantId == null;
    }
}
