package ai.octryx.capisco.housekeeping;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * A chained statement of what was removed from the audit chain, so cutting its front is detectable.
 * It records the range, count and last removed hash (the next entry's {@code prev_hash}), not the removed content.
 */
@Entity
@Table(name = "audit_seal")
public class AuditSeal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "sealed_at", nullable = false)
    private LocalDateTime sealedAt;

    @Column(name = "sealed_by", length = 100)
    private String sealedBy;

    /** Oldest and newest entry removed under this seal. */
    @Column(name = "removed_from_id")
    private Long removedFromId;

    @Column(name = "removed_to_id")
    private Long removedToId;

    @Column(name = "removed_from_time")
    private Instant removedFromTime;

    @Column(name = "removed_to_time")
    private Instant removedToTime;

    @Column(name = "removed_count", nullable = false)
    private long removedCount;

    /** The chain hash of the last removed entry, which the first surviving entry's {@code prev_hash} must equal. */
    @Column(name = "last_removed_hash", length = 64)
    private String lastRemovedHash;

    /** A running hash over every removed entry's chain hash, so an export can be shown complete and unaltered. */
    @Column(name = "content_hash", length = 64)
    private String contentHash;

    @Column(name = "prev_seal_hash", length = 64)
    private String prevSealHash;

    @Column(name = "seal_hash", length = 64, nullable = false)
    private String sealHash;

    protected AuditSeal() {
    }

    AuditSeal(String sealedBy, Long removedFromId, Long removedToId, Instant removedFromTime,
              Instant removedToTime, long removedCount, String lastRemovedHash,
              String contentHash, String prevSealHash) {
        this.sealedAt = LocalDateTime.now();
        this.sealedBy = sealedBy;
        this.removedFromId = removedFromId;
        this.removedToId = removedToId;
        this.removedFromTime = removedFromTime;
        this.removedToTime = removedToTime;
        this.removedCount = removedCount;
        this.lastRemovedHash = lastRemovedHash;
        this.contentHash = contentHash;
        this.prevSealHash = prevSealHash;
    }

    void setSealHash(String sealHash) {
        this.sealHash = sealHash;
    }

    /**
     * Everything the seal claims, in a fixed order, for hashing; order and separator are part of the format.
     * Nulls are written as empty fields so a missing value cannot shift the next one.
     */
    String fingerprintSource() {
        return String.join("|",
                n(removedFromId), n(removedToId),
                n(removedFromTime), n(removedToTime),
                String.valueOf(removedCount),
                n(lastRemovedHash), n(contentHash), n(prevSealHash));
    }

    private static String n(Object value) {
        return value == null ? "" : value.toString();
    }

    public Long getId() {
        return id;
    }

    public LocalDateTime getSealedAt() {
        return sealedAt;
    }

    public String getSealedBy() {
        return sealedBy;
    }

    public Long getRemovedFromId() {
        return removedFromId;
    }

    public Long getRemovedToId() {
        return removedToId;
    }

    public Instant getRemovedFromTime() {
        return removedFromTime;
    }

    public Instant getRemovedToTime() {
        return removedToTime;
    }

    public long getRemovedCount() {
        return removedCount;
    }

    public String getLastRemovedHash() {
        return lastRemovedHash;
    }

    public String getContentHash() {
        return contentHash;
    }

    public String getPrevSealHash() {
        return prevSealHash;
    }

    public String getSealHash() {
        return sealHash;
    }
}
