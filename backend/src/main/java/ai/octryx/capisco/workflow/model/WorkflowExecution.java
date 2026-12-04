package ai.octryx.capisco.workflow.model;

import io.hypersistence.utils.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import org.hibernate.annotations.Type;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** History of one workflow run (initial run or resume): who, input, output, and where it failed. */
@Entity
@Table(name = "workflow_executions", indexes = {
    @Index(name = "idx_wf_exec_workflow", columnList = "workflow_id"),
    @Index(name = "idx_wf_exec_started", columnList = "started_at"),
    @Index(name = "idx_wf_exec_status", columnList = "status")
})
public class WorkflowExecution {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "execution_id", unique = true, nullable = false, length = 64)
    private String executionId;

    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    @Column(name = "workflow_name", length = 200)
    private String workflowName;

    @Column(name = "workflow_version")
    private Integer workflowVersion;

    /** completed | paused | failed */
    @Column(nullable = false, length = 20)
    private String status;

    @Column(name = "triggered_by", length = 100)
    private String triggeredBy;

    /** Where the run came from: test | internal | resume-approval | resume-timer */
    @Column(length = 40)
    private String source;

    /** On resumes: the node execution was continued from. */
    @Column(name = "resumed_from_node", length = 100)
    private String resumedFromNode;

    @Type(JsonType.class)
    @Column(name = "input_data", columnDefinition = "JSONB")
    private Map<String, Object> inputData;

    @Type(JsonType.class)
    @Column(name = "response_data", columnDefinition = "JSONB")
    private Map<String, Object> responseData;

    @Type(JsonType.class)
    @Column(name = "execution_path", columnDefinition = "JSONB")
    private List<Map<String, Object>> executionPath;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    /** Strips \u0000 from the JSONB fields before saving; PostgreSQL rejects it in jsonb. */
    @PrePersist
    @PreUpdate
    void sanitizeLog() {
        inputData = sanitizeMap(inputData, newVisitedSet(), 0);
        responseData = sanitizeMap(responseData, newVisitedSet(), 0);
        if (executionPath != null) {
            List<Map<String, Object>> cleaned = new java.util.ArrayList<>();
            for (Map<String, Object> step : executionPath) {
                cleaned.add(sanitizeMap(step, newVisitedSet(), 0));
            }
            executionPath = cleaned;
        }
    }

    /** Run variables refer back to themselves (input, loopResults), so the walk remembers visited objects. */
    private static java.util.Set<Object> newVisitedSet() {
        return java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
    }

    private static final int MAX_DEPTH = 40;

    private static Map<String, Object> sanitizeMap(Map<String, Object> map,
                                                    java.util.Set<Object> visited, int depths) {
        if (map == null) return null;
        if (depths > MAX_DEPTH || !visited.add(map)) {
            return Map.of("_note", depths > MAX_DEPTH ? "nested too deeply" : "already contained");
        }
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        map.forEach((k, v) -> out.put(k, sanitize(v, visited, depths + 1)));
        return out;
    }

    @SuppressWarnings("unchecked")
    private static Object sanitize(Object value, java.util.Set<Object> visited, int depths) {
        if (value instanceof String text) {
            StringBuilder sb = new StringBuilder(text.length());
            for (int i = 0; i < text.length(); i++) {
                char c = text.charAt(i);
                if (c >= 0x20 || c == '\n' || c == '\r' || c == '\t') {
                    sb.append(c);
                }
            }
            return sb.length() == text.length() ? text : sb.toString();
        }
        if (value instanceof Map<?, ?> m) {
            return sanitizeMap((Map<String, Object>) m, visited, depths);
        }
        if (value instanceof List<?> l) {
            if (depths > MAX_DEPTH || !visited.add(l)) {
                return List.of();
            }
            List<Object> out = new java.util.ArrayList<>();
            l.forEach(e -> out.add(sanitize(e, visited, depths + 1)));
            return out;
        }
        return value;
    }

    @Column(name = "paused_node_id", length = 100)
    private String pausedNodeId;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "duration_ms")
    private Long durationMs;

    public Long getId() { return id; }
    public String getExecutionId() { return executionId; }
    public void setExecutionId(String executionId) { this.executionId = executionId; }
    public Long getWorkflowId() { return workflowId; }
    public void setWorkflowId(Long workflowId) { this.workflowId = workflowId; }
    public String getWorkflowName() { return workflowName; }
    public void setWorkflowName(String workflowName) { this.workflowName = workflowName; }
    public Integer getWorkflowVersion() { return workflowVersion; }
    public void setWorkflowVersion(Integer workflowVersion) { this.workflowVersion = workflowVersion; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTriggeredBy() { return triggeredBy; }
    public void setTriggeredBy(String triggeredBy) { this.triggeredBy = triggeredBy; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getResumedFromNode() { return resumedFromNode; }
    public void setResumedFromNode(String resumedFromNode) { this.resumedFromNode = resumedFromNode; }
    public Map<String, Object> getInputData() { return inputData; }
    public void setInputData(Map<String, Object> inputData) { this.inputData = inputData; }
    public Map<String, Object> getResponseData() { return responseData; }
    public void setResponseData(Map<String, Object> responseData) { this.responseData = responseData; }
    public List<Map<String, Object>> getExecutionPath() { return executionPath; }
    public void setExecutionPath(List<Map<String, Object>> executionPath) { this.executionPath = executionPath; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public String getPausedNodeId() { return pausedNodeId; }
    public void setPausedNodeId(String pausedNodeId) { this.pausedNodeId = pausedNodeId; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public void setStartedAt(LocalDateTime startedAt) { this.startedAt = startedAt; }
    public Long getDurationMs() { return durationMs; }
    public void setDurationMs(Long durationMs) { this.durationMs = durationMs; }
}
