package ai.octryx.capisco.ontology;

import jakarta.persistence.*;

import java.time.Instant;

/**
 * One version of an ontology. An ontology has at most one draft and one published version; publishing archives the
 * version that was published before, and an archived version can be published again.
 */
@Entity
@Table(name = "ontology_versions",
        uniqueConstraints = @UniqueConstraint(columnNames = {"ontology_id", "version_number"}))
public class OntologyVersion {

    public enum State { DRAFT, PUBLISHED, ARCHIVED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The ontology this version belongs to (see {@link Ontology}, which knows the owning workspace). */
    @Column(name = "ontology_id")
    private Long ontologyId;

    @Column(name = "version_number", nullable = false)
    private int versionNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private State state = State.DRAFT;

    /** The model as JSON (see OntologyJson). */
    @Column(columnDefinition = "TEXT", nullable = false)
    private String model;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "published_by", length = 100)
    private String publishedBy;

    public Long getId() { return id; }
    public Long getOntologyId() { return ontologyId; }
    public void setOntologyId(Long ontologyId) { this.ontologyId = ontologyId; }
    public int getVersionNumber() { return versionNumber; }
    public void setVersionNumber(int versionNumber) { this.versionNumber = versionNumber; }
    public State getState() { return state; }
    public void setState(State state) { this.state = state; }
    public String getModel() { return model; }
    public void setModel(String model) { this.model = model; this.updatedAt = Instant.now(); }
    public Instant getCreatedAt() { return createdAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
    public String getPublishedBy() { return publishedBy; }
    public void setPublishedBy(String publishedBy) { this.publishedBy = publishedBy; }
}
