package ai.octryx.capisco.staging.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * What this environment looked like right after its last pull from a target: one hash per exported file. It is what
 * lets a pull tell "the repository brings something new" apart from "somebody changed this here since" - the second
 * must not be overwritten silently (see PullGuard).
 */
@Entity
@Table(name = "staging_baseline")
public class StagingBaseline {

    @Id
    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "taken_at", nullable = false)
    private LocalDateTime takenAt;

    /**
     * The export format the hashes were taken in (StagingExportService.FORMAT). Null for baselines from before the
     * field existed.
     */
    @Column(name = "format")
    private Integer format;

    /** JSON object: path -> sha-256 of the exported content. */
    @Column(nullable = false, columnDefinition = "text")
    private String hashes;

    public Long getTargetId() { return targetId; }
    public void setTargetId(Long targetId) { this.targetId = targetId; }
    public LocalDateTime getTakenAt() { return takenAt; }
    public void setTakenAt(LocalDateTime takenAt) { this.takenAt = takenAt; }
    public String getHashes() { return hashes; }
    public Integer getFormat() { return format; }
    public void setFormat(Integer format) { this.format = format; }
    public void setHashes(String hashes) { this.hashes = hashes; }
}
