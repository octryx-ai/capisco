package ai.octryx.capisco.workflow.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import io.hypersistence.utils.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** A scheduled workflow job with snapshots of the graph and context it resumes with. */
@Entity
@Table(name = "workflow_jobs", indexes = {
    @Index(name = "idx_workflow_jobs_status", columnList = "status"),
    @Index(name = "idx_workflow_jobs_scheduled_time", columnList = "scheduled_time"),
    @Index(name = "idx_workflow_jobs_priority", columnList = "priority DESC"),
    @Index(name = "idx_workflow_jobs_batch_id", columnList = "batch_id"),
    @Index(name = "idx_workflow_jobs_workflow_id", columnList = "workflow_id")
})
@Getter
@Setter
public class WorkflowJob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "job_id", unique = true, nullable = false, length = 255)
    private String jobId;

    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    @Column(name = "workflow_version", nullable = false)
    private Integer workflowVersion;

    @Column(name = "workflow_current_version_at_creation")
    private Integer workflowCurrentVersionAtCreation;

    @Column(name = "node_id", nullable = false, length = 255)
    private String nodeId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 50)
    private JobStatus status = JobStatus.SCHEDULED;

    @Column(name = "priority")
    private Integer priority = 5;

    @Column(name = "scheduled_time", nullable = false)
    private LocalDateTime scheduledTime;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "started_at")
    private LocalDateTime startedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Type(JsonType.class)
    @Column(name = "input_data", columnDefinition = "JSONB")
    private Map<String, Object> inputData;

    @Type(JsonType.class)
    @Column(name = "context_data", columnDefinition = "JSONB")
    private Map<String, Object> contextData;

    @Type(JsonType.class)
    @Column(name = "current_node_data", columnDefinition = "JSONB")
    private Map<String, Object> currentNodeData;

    @Type(JsonType.class)
    @Column(name = "node_definition_snapshot", columnDefinition = "JSONB")
    private Map<String, Object> nodeDefinitionSnapshot;

    @Type(JsonType.class)
    @Column(name = "workflow_nodes_snapshot", columnDefinition = "JSONB")
    private List<Map<String, Object>> workflowNodesSnapshot;

    @Type(JsonType.class)
    @Column(name = "workflow_edges_snapshot", columnDefinition = "JSONB")
    private List<Map<String, Object>> workflowEdgesSnapshot;

    @Type(JsonType.class)
    @Column(name = "execution_path_snapshot", columnDefinition = "JSONB")
    private List<Map<String, Object>> executionPathSnapshot;

    @Enumerated(EnumType.STRING)
    @Column(name = "timer_mode", nullable = false, length = 20)
    private TimerMode timerMode;

    @Column(name = "max_retries")
    private Integer maxRetries = 3;

    @Column(name = "retry_count")
    private Integer retryCount = 0;

    @Column(name = "timeout_minutes")
    private Integer timeoutMinutes = 1440;

    @Column(name = "batch_id", length = 255)
    private String batchId;

    @Column(name = "batch_size")
    private Integer batchSize;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "stack_trace", columnDefinition = "TEXT")
    private String stackTrace;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Type(JsonType.class)
    @Column(name = "tags", columnDefinition = "JSONB")
    private Map<String, Object> tags;

    public WorkflowJob() {
        this.createdAt = LocalDateTime.now();
    }

    public WorkflowJob(String jobId, Long workflowId, Integer workflowVersion, String nodeId) {
        this();
        this.jobId = jobId;
        this.workflowId = workflowId;
        this.workflowVersion = workflowVersion;
        this.nodeId = nodeId;
    }

    @JsonIgnore
    public boolean hasVersionDrift() {
        return workflowCurrentVersionAtCreation != null && 
               !workflowCurrentVersionAtCreation.equals(workflowVersion);
    }

    @Override
    public String toString() {
        return String.format("WorkflowJob{id=%s, jobId='%s', workflowId=%d, version=%d, status=%s, scheduledTime=%s}", 
                           id, jobId, workflowId, workflowVersion, status, scheduledTime);
    }
}