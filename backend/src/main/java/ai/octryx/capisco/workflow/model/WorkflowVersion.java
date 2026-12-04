package ai.octryx.capisco.workflow.model;

import jakarta.persistence.*;
import org.hibernate.annotations.Type;
import io.hypersistence.utils.hibernate.type.json.JsonType;

import java.time.LocalDateTime;

/** A version of a workflow with its nodes and edges stored as JSON. */
@Entity
@Table(name = "workflow_versions")
public class WorkflowVersion {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "workflow_id", nullable = false)
    private Workflow workflow;

    @Column(nullable = false)
    private Integer version;

    @Column(nullable = false)
    private boolean draft = false;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(columnDefinition = "TEXT")
    private String comment;

    @Type(JsonType.class)
    @Column(name = "nodes_data", columnDefinition = "JSONB")
    private Object nodesData;

    @Type(JsonType.class)
    @Column(name = "edges_data", columnDefinition = "JSONB")
    private Object edgesData;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }


    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Workflow getWorkflow() {
        return workflow;
    }

    public void setWorkflow(Workflow workflow) {
        this.workflow = workflow;
    }

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
    }

    public boolean isDraft() {
        return draft;
    }

    public void setDraft(boolean draft) {
        this.draft = draft;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }

    public Object getNodesData() {
        return nodesData;
    }

    public void setNodesData(Object nodesData) {
        this.nodesData = nodesData;
    }

    public Object getEdgesData() {
        return edgesData;
    }

    public void setEdgesData(Object edgesData) {
        this.edgesData = edgesData;
    }
}