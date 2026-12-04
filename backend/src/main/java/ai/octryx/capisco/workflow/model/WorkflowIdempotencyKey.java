package ai.octryx.capisco.workflow.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** Remembers that a business operation was processed, so a repeated message is not executed twice; scope separates flows. */
@Entity
@Table(name = "workflow_idempotency",
       uniqueConstraints = @UniqueConstraint(columnNames = {"scope", "idem_key"}))
public class WorkflowIdempotencyKey {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "scope", nullable = false, length = 200)
    private String scope;

    @Column(name = "idem_key", nullable = false, length = 500)
    private String key;

    @Column(name = "first_seen_at", nullable = false)
    private LocalDateTime firstSeenAt;

    /** Free-form note, e.g. the identifier of the object that was created. */
    @Column(name = "note", length = 1000)
    private String note;

    @PrePersist
    void touch() {
        if (firstSeenAt == null) {
            firstSeenAt = LocalDateTime.now();
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getScope() { return scope; }
    public void setScope(String scope) { this.scope = scope; }
    public String getKey() { return key; }
    public void setKey(String key) { this.key = key; }
    public LocalDateTime getFirstSeenAt() { return firstSeenAt; }
    public void setFirstSeenAt(LocalDateTime firstSeenAt) { this.firstSeenAt = firstSeenAt; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
