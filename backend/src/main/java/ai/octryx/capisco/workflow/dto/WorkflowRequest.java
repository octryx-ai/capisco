package ai.octryx.capisco.workflow.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** Request body for creating and updating workflows. */
public class WorkflowRequest {
    
    @NotBlank(message = "Workflow name is required")
    private String name;
    
    private String description;
    
    @NotBlank(message = "Entry point is required")
    private String entryPoint;

    /** USER or SYSTEM - see Workflow.ExecutionKind. */
    @com.fasterxml.jackson.annotation.JsonProperty("executionKind")
    private String executionKind;
    
    private boolean active = false;

    /** Stages the workflow exists on (stage.StageService), comma separated; empty = everywhere. */
    private String stages;

    public String getStages() {
        return stages;
    }

    public void setStages(String stages) {
        this.stages = stages;
    }
    
    @NotNull(message = "Nodes data is required")
    private List<Object> nodes;
    
    @NotNull(message = "Edges data is required")
    private List<Object> edges;
    
    private String comment;

    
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

    public List<Object> getNodes() {
        return nodes;
    }

    public void setNodes(List<Object> nodes) {
        this.nodes = nodes;
    }

    public List<Object> getEdges() {
        return edges;
    }

    public void setEdges(List<Object> edges) {
        this.edges = edges;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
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