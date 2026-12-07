package ai.octryx.capisco.blob;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * Metadata of a stored file. Who may read it follows its owner record ({@code ownerKind} and {@code ownerRef}), never
 * the file itself; the content lives in the configured storage under a random key.
 */
@Entity
@Table(name = "stored_blob",
        uniqueConstraints = @UniqueConstraint(name = "uk_stored_blob_uid", columnNames = "blob_uid"),
        indexes = @Index(name = "idx_stored_blob_owner", columnList = "owner_kind,owner_ref"))
@Getter
@Setter
public class StoredBlob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "blob_uid", nullable = false, length = 40, updatable = false)
    private String blobUid;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "owner_kind", nullable = false, length = 60, updatable = false)
    private String ownerKind;

    @Column(name = "owner_ref", nullable = false, length = 400, updatable = false)
    private String ownerRef;

    @Column(name = "filename", nullable = false, length = 255)
    private String filename;

    @Column(name = "media_type", length = 150)
    private String mediaType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "sha256", length = 64)
    private String sha256;

    @Column(name = "storage", nullable = false, length = 20)
    private String storage;

    @Column(name = "storage_key", nullable = false, length = 80)
    private String storageKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "scan_status", nullable = false, length = 20)
    private ScanStatus scanStatus = ScanStatus.UNSCANNED;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "deleted", nullable = false)
    private boolean deleted;
}
