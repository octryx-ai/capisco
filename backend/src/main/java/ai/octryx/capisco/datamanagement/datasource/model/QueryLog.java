package ai.octryx.capisco.datamanagement.datasource.model;

import io.hypersistence.utils.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import org.hibernate.annotations.Type;

import java.time.LocalDateTime;
import java.util.List;

/** One query executed against a data source. */
@Entity
@Table(name = "query_logs", indexes = {
        @Index(name = "ix_query_logs_executed", columnList = "executedAt"),
        @Index(name = "ix_query_logs_fingerprint", columnList = "fingerprint")
})
public class QueryLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "datasource_id", nullable = false)
    private DataSource dataSource;

    @Column(length = 100)
    private String username;

    @Column(columnDefinition = "TEXT")
    private String query;

    // Execution time in milliseconds
    private Long executionTime;

    @Column(nullable = false, updatable = false)
    private LocalDateTime executedAt;

    @Column(length = 255)
    private String status;

    @Column(columnDefinition = "TEXT")
    private String errorMessage;

    /** Running identifier - links the running query with its log entry. */
    @Column(name = "query_id", length = 40)
    private String queryId;

    /**
     * The values, separate from the query text. Once substituted they could no
     * longer be cleanly extracted, and they are exactly what a replay needs.
     */
    @Type(JsonType.class)
    @Column(name = "params", columnDefinition = "jsonb")
    private List<Object> params;

    /** Query text without values and formatting - for grouping identical shapes. */
    @Column(name = "fingerprint", length = 120)
    private String fingerprint;

    /** PAGE, WORKFLOW, DATASET or UNKNOWN. */
    @Column(name = "origin", length = 20)
    private String origin;

    /** Which page, which flow including the node. */
    @Column(name = "origin_detail")
    private String originDetail;

    @Column(name = "row_count")
    private Integer rowCount;

    /** Stopped by hand - distinguishes an intervention from an error. */
    @Column(name = "cancelled")
    private Boolean cancelled;

    public String getQueryId() { return queryId; }
    public void setQueryId(String queryId) { this.queryId = queryId; }

    public List<Object> getParams() { return params; }
    public void setParams(List<Object> params) { this.params = params; }

    public String getFingerprint() { return fingerprint; }
    public void setFingerprint(String fingerprint) { this.fingerprint = fingerprint; }

    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }

    public String getOriginDetail() { return originDetail; }
    public void setOriginDetail(String originDetail) { this.originDetail = originDetail; }

    public Integer getRowCount() { return rowCount; }
    public void setRowCount(Integer rowCount) { this.rowCount = rowCount; }

    public Boolean getCancelled() { return cancelled; }
    public void setCancelled(Boolean cancelled) { this.cancelled = cancelled; }

    // Default constructor
    public QueryLog() {
        this.executedAt = LocalDateTime.now();
    }

    // Constructor with parameters
    public QueryLog(DataSource dataSource, String username, String query) {
        this.dataSource = dataSource;
        this.username = username;
        this.query = query;
        this.executedAt = LocalDateTime.now();
        this.status = "STARTED";
    }

    // Getters and setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public DataSource getDataSource() {
        return dataSource;
    }

    public void setDataSource(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getQuery() {
        return query;
    }

    public void setQuery(String query) {
        this.query = query;
    }

    public Long getExecutionTime() {
        return executionTime;
    }

    public void setExecutionTime(Long executionTime) {
        this.executionTime = executionTime;
    }

    public LocalDateTime getExecutedAt() {
        return executedAt;
    }

    public void setExecutedAt(LocalDateTime executedAt) {
        this.executedAt = executedAt;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void setErrorMessage(String errorMessage) {
        this.errorMessage = errorMessage;
    }

    // Method to mark query as successful and set execution time
    public void markSuccess(long executionTimeMs) {
        this.status = "SUCCESS";
        this.executionTime = executionTimeMs;
    }

    // Method to mark query as failed and set error message
    public void markFailed(String errorMessage, long executionTimeMs) {
        this.status = "FAILED";
        this.errorMessage = errorMessage;
        this.executionTime = executionTimeMs;
    }
}