package ai.octryx.capisco.appbuilder.icons;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * An uploaded icon picture under its key; an upload under a built-in key replaces it installation-wide. Installation-
 * wide (no tenant), at most 200 KB, stored in the database.
 */
@Entity
@Table(name = "appbuilder_icon")
@Getter
@Setter
public class IconAsset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "icon_key", nullable = false, unique = true, length = 64)
    private String iconKey;

    @Column(name = "label", length = 255)
    private String label;

    @Column(name = "content_type", nullable = false, length = 40)
    private String contentType;

    @Column(name = "bytes", nullable = false)
    private byte[] bytes;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;
}
