package ai.octryx.capisco.workflow.dto;

import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowVersion;

import java.time.LocalDateTime;

/** Workflow data in API responses. */
public class WorkflowDTO {
    
    private Long id;
    private String name;
    private String description;
    private String entryPoint;

    /** USER or SYSTEM - decides the tenant separation. */
    @com.fasterxml.jackson.annotation.JsonProperty("executionKind")
    private String executionKind;
    private boolean active;

    /** Stages the workflow exists on (stage.StageService), comma separated; empty = everywhere. */
    private String stages;

    public String getStages() {
        return stages;
    }

    public void setStages(String stages) {
        this.stages = stages;
    }
    private Integer version;
    private Integer draftVersion;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private long versionCount;
    /** Owning workspace; null = Global. */
    private Long workspaceId;
    /** Workspaces a Global workflow is assigned to; filled by the listing. */
    private java.util.List<Long> assignedWorkspaceIds = java.util.List.of();

    public Long getWorkspaceId() { return workspaceId; }
    public void setWorkspaceId(Long workspaceId) { this.workspaceId = workspaceId; }
    public boolean isGlobal() { return workspaceId == null; }
    public java.util.List<Long> getAssignedWorkspaceIds() { return assignedWorkspaceIds; }
    public void setAssignedWorkspaceIds(java.util.List<Long> ids) { this.assignedWorkspaceIds = ids; }

    public WorkflowDTO() {
    }

    public WorkflowDTO(Workflow workflow) {
        this.id = workflow.getId();
        this.name = workflow.getName();
        this.description = workflow.getDescription();
        this.entryPoint = workflow.getEntryPoint();
        // Without it the editor would only ever show the default.
        this.executionKind = workflow.getExecutionKind().name();
        this.active = workflow.isActive();
        this.stages = workflow.getStages();
        this.version = workflow.getCurrentVersion();
        this.draftVersion = workflow.getDraftVersion();
        this.createdAt = workflow.getCreatedAt();
        this.updatedAt = workflow.getUpdatedAt();
        this.versionCount = workflow.getVersionCount();
        this.workspaceId = workflow.getWorkspaceId();
    }

    public WorkflowDTO(Workflow workflow, long versionCount) {
        this(workflow);
        this.versionCount = versionCount;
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

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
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

    public void setVersionCount(long versionCount) {
        this.versionCount = versionCount;
    }

    @com.fasterxml.jackson.annotation.JsonProperty("executionKind")
    public String getExecutionKind() {
        return executionKind;
    }

    @com.fasterxml.jackson.annotation.JsonProperty("executionKind")
    public void setExecutionKind(String executionKind) {
        this.executionKind = executionKind;
    }
}