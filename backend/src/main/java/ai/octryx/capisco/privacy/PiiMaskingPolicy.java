package ai.octryx.capisco.privacy;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Who must ({@link Mode#MANDATORY}) or should ({@link Mode#DEFAULT_ON}) work masked: everybody, a role, a group or a
 * tenant subtree. Without any row masking is optional and off; MANDATORY wins.
 */
@Entity
@Table(name = "pii_masking_policy",
        uniqueConstraints = @UniqueConstraint(name = "uq_pii_policy_scope", columnNames = {"scope", "scope_value"}))
public class PiiMaskingPolicy {

    public enum Scope { ALL, ROLE, GROUP, TENANT }

    public enum Mode { MANDATORY, DEFAULT_ON }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope", nullable = false, length = 16)
    private Scope scope;

    /** Role name, group name or tenant id; "*" for ALL. */
    @Column(name = "scope_value", nullable = false, length = 120)
    private String scopeValue;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 16)
    private Mode mode;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "changed_by", length = 100)
    private String changedBy;

    @Column(name = "changed_at")
    private LocalDateTime changedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Scope getScope() { return scope; }
    public void setScope(Scope scope) { this.scope = scope; }
    public String getScopeValue() { return scopeValue; }
    public void setScopeValue(String scopeValue) { this.scopeValue = scopeValue; }
    public Mode getMode() { return mode; }
    public void setMode(Mode mode) { this.mode = mode; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getChangedBy() { return changedBy; }
    public void setChangedBy(String changedBy) { this.changedBy = changedBy; }
    public LocalDateTime getChangedAt() { return changedAt; }
    public void setChangedAt(LocalDateTime changedAt) { this.changedAt = changedAt; }
}
