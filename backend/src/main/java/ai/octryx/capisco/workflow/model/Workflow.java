package ai.octryx.capisco.workflow.model;

import jakarta.persistence.*;
import org.hibernate.annotations.Formula;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** A workflow; each has several versions, one of which is current. */
@Entity
@Table(name = "workflows")
public class Workflow {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private String entryPoint;

    /**
     * Who executes the flow. USER flows see only the logged-in user's tenant scope (nothing without a user);
     * SYSTEM flows (schedule, queue, batch) process all tenants and must be chosen explicitly.
     */
    public enum ExecutionKind { USER, SYSTEM }

    // Nullable so the column can be added to populated tables; getExecutionKind never returns null.
    @Enumerated(EnumType.STRING)
    @Column(name = "execution_kind", length = 16)
    private ExecutionKind executionKind = ExecutionKind.USER;

    @Column(nullable = false)
    private boolean active = false;

    /** Stages this object exists on (stage.StageService), comma separated; empty = everywhere. */
    @Column(name = "stages", length = 100)
    private String stages;

    @Column(name = "current_version")
    private Integer currentVersion = 1;
    
    @Column(name = "draft_version")
    private Integer draftVersion;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "workflow", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<WorkflowVersion> versions = new ArrayList<>();

    /** Number of versions as a formula, so the overview does not load every version's JSON. */
    @Formula("(select count(*) from workflow_versions v where v.workflow_id = id)")
    private long versionCount;
    
    @PrePersist
    protected void onCreate() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }

        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }


    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getEntryPoint() {
        return entryPoint;
    }

    public void setEntryPoint(String entryPoint) {
        this.entryPoint = entryPoint;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Integer getCurrentVersion() {
        return currentVersion;
    }

    public void setCurrentVersion(Integer currentVersion) {
        this.currentVersion = currentVersion;
    }

    public Integer getDraftVersion() {
        return draftVersion;
    }

    public void setDraftVersion(Integer draftVersion) {
        this.draftVersion = draftVersion;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public long getVersionCount() {
        return versionCount;
    }

    public List<WorkflowVersion> getVersions() {
        return versions;
    }

    public void setVersions(List<WorkflowVersion> versions) {
        this.versions = versions;
    }

    public void addVersion(WorkflowVersion version) {
        versions.add(version);
        version.setWorkflow(this);
    }

    public void removeVersion(WorkflowVersion version) {
        versions.remove(version);
        version.setWorkflow(null);
    }

    /** Stable identifier across environments; the numeric id differs per environment. */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    /** Owning workspace; null = Global, then only assigned workspaces may use it (see workspace.ownership). */
    @Column(name = "workspace_id")
    private Long workspaceId;

    public Long getWorkspaceId() {
        return workspaceId;
    }

    public void setWorkspaceId(Long workspaceId) {
        this.workspaceId = workspaceId;
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }

    /** Never null: an existing flow without an entry counts as a user flow. */
    public ExecutionKind getExecutionKind() {
        return executionKind != null ? executionKind : ExecutionKind.USER;
    }

    public void setExecutionKind(ExecutionKind executionKind) {
        this.executionKind = executionKind != null ? executionKind : ExecutionKind.USER;
    }

    public String getStages() {
        return stages;
    }

    public void setStages(String stages) {
        this.stages = stages == null || stages.isBlank() ? null : stages.trim();
    }
}