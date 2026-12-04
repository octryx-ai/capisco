package ai.octryx.capisco.audit.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;

import java.time.LocalDateTime;

/**
 * An entry in the technical access log: who called which endpoint, with address, browser and duration; not the audit record ({@link AuditLogEntry}).
 * Kept with a retention period and composite {@code (column, timestamp DESC)} indexes.
 */
@Entity
@Table(name = "audit_logs", indexes = {
        // The listing: only by timestamp, descending.
        @Index(name = "ix_audit_logs_timestamp", columnList = "timestamp DESC"),
        // The view on one user or one action - each including the sort order, so
        // that the sort drops out and not only the scan.
        @Index(name = "ix_audit_logs_user", columnList = "username, timestamp DESC"),
        @Index(name = "ix_audit_logs_action", columnList = "action, timestamp DESC"),
        // Following one session: all calls of one login.
        @Index(name = "ix_audit_logs_session", columnList = "sessionId, timestamp DESC")
})
public class AccessLogEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private LocalDateTime timestamp;

    @Column(length = 100)  // Increased from 50 to 100
    private String sessionId;

    @Column(length = 255)  // Increased from 100 to 255
    private String username;

    @Column(length = 255)  // Increased from 100 to 255
    private String action;

    @Column(length = 500)  // Increased from 255 to 500
    private String endpoint;

    @Column(length = 20)   // Increased from 10 to 20
    private String httpMethod;
    
    @Column(length = 100)  // Increased from 50 to 100
    private String ipAddress;
    
    @Column(columnDefinition = "TEXT")  // Changed from length=100 to TEXT
    private String userAgent;
    
    @Column(columnDefinition = "TEXT")
    private String requestParams;
    
    @Column(columnDefinition = "TEXT")
    private String responseStatus;
    
    @Column(columnDefinition = "TEXT")
    private String details;
    
    @Column
    private Long executionTimeMs;

    public AccessLogEntry() {
        this.timestamp = LocalDateTime.now();
    }

    public AccessLogEntry(String sessionId, String username, String action, String endpoint, String httpMethod) {
        this();
        this.sessionId = sessionId;
        this.username = username;
        this.action = action;
        this.endpoint = endpoint;
        this.httpMethod = httpMethod;
    }
    
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public LocalDateTime getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(LocalDateTime timestamp) {
        this.timestamp = timestamp;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getAction() {
        return action;
    }

    public void setAction(String action) {
        this.action = action;
    }

    public String getEndpoint() {
        return endpoint;
    }

    public void setEndpoint(String endpoint) {
        this.endpoint = endpoint;
    }

    public String getHttpMethod() {
        return httpMethod;
    }

    public void setHttpMethod(String httpMethod) {
        this.httpMethod = httpMethod;
    }

    public String getIpAddress() {
        return ipAddress;
    }

    public void setIpAddress(String ipAddress) {
        this.ipAddress = ipAddress;
    }

    public String getUserAgent() {
        return userAgent;
    }

    public void setUserAgent(String userAgent) {
        this.userAgent = userAgent;
    }

    public String getRequestParams() {
        return requestParams;
    }

    public void setRequestParams(String requestParams) {
        this.requestParams = requestParams;
    }

    public String getResponseStatus() {
        return responseStatus;
    }

    public void setResponseStatus(String responseStatus) {
        this.responseStatus = responseStatus;
    }

    public String getDetails() {
        return details;
    }

    public void setDetails(String details) {
        this.details = details;
    }

    public Long getExecutionTimeMs() {
        return executionTimeMs;
    }

    public void setExecutionTimeMs(Long executionTimeMs) {
        this.executionTimeMs = executionTimeMs;
    }

    @Override
    public String toString() {
        return "AccessLogEntry{" +
                "id=" + id +
                ", timestamp=" + timestamp +
                ", sessionId='" + sessionId + '\'' +
                ", username='" + username + '\'' +
                ", action='" + action + '\'' +
                ", endpoint='" + endpoint + '\'' +
                ", httpMethod='" + httpMethod + '\'' +
                '}';
    }
}