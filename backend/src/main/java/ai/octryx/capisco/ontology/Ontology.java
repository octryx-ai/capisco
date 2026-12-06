package ai.octryx.capisco.ontology;

import jakarta.persistence.*;

import java.time.Instant;

/**
 * The ontology of one workspace, or the Global one ({@code workspace_id} null) that administrators keep and assign
 * to workspaces. An owned object like a dataset; its versions are rows of {@link OntologyVersion}.
 */
@Entity
@Table(name = "ontologies")
public class Ontology {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "workspace_id")
    private Long workspaceId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Long getWorkspaceId() { return workspaceId; }
    public void setWorkspaceId(Long workspaceId) { this.workspaceId = workspaceId; }
    public Instant getCreatedAt() { return createdAt; }
}
