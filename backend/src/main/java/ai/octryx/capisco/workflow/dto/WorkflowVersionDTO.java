package ai.octryx.capisco.workflow.dto;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Workflow version including the full graph definition. */
public class WorkflowVersionDTO {
    
    private Long id;
    private Long workflowId;
    private Integer version;
    private boolean draft;
    private String createdBy;
    private LocalDateTime createdAt;
    private String comment;
    private List<Object> nodes;
    private List<Object> edges;

    private static final ObjectMapper objectMapper = new ObjectMapper();
    
    public WorkflowVersionDTO() {
        this.nodes = new ArrayList<>();
        this.edges = new ArrayList<>();
    }
    
    public WorkflowVersionDTO(WorkflowVersion version) {
        this.id = version.getId();
        this.workflowId = version.getWorkflow() != null ? version.getWorkflow().getId() : null;
        this.version = version.getVersion();
        this.draft = version.isDraft();
        this.createdBy = version.getCreatedBy();
        this.createdAt = version.getCreatedAt();
        this.comment = version.getComment();
        
        try {
            if (version.getNodesData() != null) {
                if (version.getNodesData() instanceof String) {
                    // Handle string representation (legacy data)
                    String nodesDataStr = (String) version.getNodesData();
                    if (!nodesDataStr.isEmpty()) {
                        this.nodes = objectMapper.readValue(nodesDataStr, 
                                objectMapper.getTypeFactory().constructCollectionType(List.class, Object.class));
                    } else {
                        this.nodes = new ArrayList<>();
                    }
                } else {
                    this.nodes = (List<Object>) version.getNodesData();
                    if (this.nodes == null) {
                        this.nodes = new ArrayList<>();
                    }
                }
            } else {
                this.nodes = new ArrayList<>();
            }
            
            if (version.getEdgesData() != null) {
                if (version.getEdgesData() instanceof String) {
                    // Handle string representation (legacy data)
                    String edgesDataStr = (String) version.getEdgesData();
                    if (!edgesDataStr.isEmpty()) {
                        this.edges = objectMapper.readValue(edgesDataStr, 
                                objectMapper.getTypeFactory().constructCollectionType(List.class, Object.class));
                    } else {
                        this.edges = new ArrayList<>();
                    }
                } else {
                    this.edges = (List<Object>) version.getEdgesData();
                    if (this.edges == null) {
                        this.edges = new ArrayList<>();
                    }
                }
            } else {
                this.edges = new ArrayList<>();
            }
        } catch (Exception e) {
            // Fall back to empty lists on parsing error
            this.nodes = new ArrayList<>();
            this.edges = new ArrayList<>();
        }
    }
    

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getWorkflowId() {
        return workflowId;
    }

    public void setWorkflowId(Long workflowId) {
        this.workflowId = workflowId;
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
}