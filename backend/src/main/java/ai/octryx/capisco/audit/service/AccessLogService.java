package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.model.AccessLogEntry;
import ai.octryx.capisco.audit.repository.AccessLogEntryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** Writes and reads the technical access log; writes only when {@code app.audit.enabled}. */
@Service
public class AccessLogService {

    private static final Logger accessLogLogger = LoggerFactory.getLogger("AUDIT_LOGGER");
    private static final Logger logger = LoggerFactory.getLogger(AccessLogService.class);

    @Value("${app.audit.enabled:false}")
    private boolean auditEnabled;

    private final AccessLogEntryRepository accessLogRepository;

    @Autowired
    public AccessLogService(AccessLogEntryRepository accessLogRepository) {
        this.accessLogRepository = accessLogRepository;
    }

    public AccessLogEntry createAccessLogEntry(
            String sessionId,
            String username,
            String action,
            String endpoint,
            String httpMethod,
            String ipAddress,
            String userAgent,
            String requestParams,
            String details) {
        
        if (!auditEnabled) {
            logger.debug("Audit logging is disabled. Not recording action: {} by user: {}", action, username);
            return null;
        }
        
        try {
            AccessLogEntry accessLog = new AccessLogEntry();
            accessLog.setSessionId(sessionId);
            accessLog.setUsername(username);
            accessLog.setAction(action);
            accessLog.setEndpoint(endpoint);
            accessLog.setHttpMethod(httpMethod);
            accessLog.setIpAddress(ipAddress);
            accessLog.setUserAgent(userAgent);
            accessLog.setRequestParams(requestParams);
            accessLog.setDetails(details);
            accessLog.setTimestamp(LocalDateTime.now());
            
            try {
                MDC.put("sessionId", sessionId != null ? sessionId : "-");
                MDC.put("username", username != null ? username : "anonymousUser");
                MDC.put("action", action != null ? action : "-");
                MDC.put("method", httpMethod != null ? httpMethod : "-");
                MDC.put("endpoint", endpoint != null ? endpoint : "-");
                accessLogLogger.info("");
            } finally {
                MDC.clear();
            }
            
            return accessLogRepository.save(accessLog);
        } catch (Exception e) {
            logger.error("Error creating audit log: {}", e.getMessage(), e);
            return null;
        }
    }

    public AccessLogEntry logAction(String sessionId, String username, String action, String endpoint, String method) {
        return createAccessLogEntry(sessionId, username, action, endpoint, method, null, null, null, null);
    }

    public AccessLogEntry logAuthentication(String sessionId, String username, boolean success, String ipAddress) {
        String action = success ? "LOGIN_SUCCESS" : "LOGIN_FAILURE";
        String details = success ? "User logged in successfully" : "Login attempt failed";
        
        return createAccessLogEntry(
                sessionId,
                username,
                action,
                "/api/auth/login",
                "POST",
                ipAddress,
                null,
                null,
                details
        );
    }

    public Optional<AccessLogEntry> findById(Long id) {
        return accessLogRepository.findById(id);
    }

    public Page<AccessLogEntry> findAll(Pageable pageable) {
        return accessLogRepository.findAll(pageable);
    }

    public List<AccessLogEntry> findByUsername(String username) {
        return accessLogRepository.findByUsernameOrderByTimestampDesc(username);
    }

    public List<AccessLogEntry> findByAction(String action) {
        return accessLogRepository.findByActionOrderByTimestampDesc(action);
    }

    public List<AccessLogEntry> findByDateRange(LocalDateTime startDate, LocalDateTime endDate) {
        return accessLogRepository.findByTimestampBetweenOrderByTimestampDesc(startDate, endDate);
    }

    public List<AccessLogEntry> findByEndpoint(String endpoint) {
        return accessLogRepository.findByEndpointContainingOrderByTimestampDesc(endpoint);
    }

    public List<AccessLogEntry> findBySessionId(String sessionId) {
        return accessLogRepository.findBySessionIdOrderByTimestampDesc(sessionId);
    }

    public List<AccessLogEntry> searchAccessLogEntries(
            String username,
            String action,
            String endpoint,
            LocalDateTime fromDate,
            LocalDateTime toDate) {
        
        return accessLogRepository.searchAccessLogEntries(username, action, endpoint, fromDate, toDate);
    }

    public boolean isAuditEnabled() {
        return auditEnabled;
    }
}