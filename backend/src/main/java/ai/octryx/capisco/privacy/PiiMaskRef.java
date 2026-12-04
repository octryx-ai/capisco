package ai.octryx.capisco.privacy;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * A mask handed to one user with the encrypted value behind it, so a click on a masked value still finds the real rows;
 * stored in the database for {@link MaskedRefStore#TTL_HOURS} hours because the application runs on several pods. The
 * key is an HMAC over user and mask, so a user resolves only masks shown to that user.
 */
@Entity
@Table(name = "pii_mask_ref", indexes = @Index(name = "ix_pii_mask_ref_created", columnList = "created_at"))
public class PiiMaskRef {

    @Id
    @Column(name = "ref_hash", length = 64)
    private String refHash;

    @Column(name = "value_enc", nullable = false, columnDefinition = "TEXT")
    private String valueEnc;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public String getRefHash() { return refHash; }
    public String getValueEnc() { return valueEnc; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
