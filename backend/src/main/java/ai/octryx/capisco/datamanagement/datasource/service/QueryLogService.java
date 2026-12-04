package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class QueryLogService {

    private final QueryLogRepository queryLogRepository;
    
    @Autowired
    public QueryLogService(QueryLogRepository queryLogRepository) {
        this.queryLogRepository = queryLogRepository;
    }
    
    /**
     * Create a new query log entry and return it
     * Uses REQUIRES_NEW to ensure the log is saved even if the calling transaction fails
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public QueryLog createQueryLog(DataSource dataSource, String username, String query) {
        QueryLog queryLog = new QueryLog(dataSource, username, query);
        return queryLogRepository.save(queryLog);
    }
    
    /**
     * Update a query log with success information
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markQuerySuccess(QueryLog queryLog, long executionTimeMs) {
        queryLog.markSuccess(executionTimeMs);
        queryLogRepository.save(queryLog);
    }
    
    /**
     * Update a query log with error information
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markQueryFailed(QueryLog queryLog, String errorMessage, long executionTimeMs) {
        queryLog.markFailed(errorMessage, executionTimeMs);
        queryLogRepository.save(queryLog);
    }
    
    /**
     * Get all query logs
     */
    @Transactional(readOnly = true)
    public List<QueryLog> getAllQueryLogs() {
        return queryLogRepository.findAll();
    }
    
    /**
     * Get query logs for a specific data source
     */
    @Transactional(readOnly = true)
    public List<QueryLog> getQueryLogsByDataSource(Long dataSourceId) {
        return queryLogRepository.findByDataSourceId(dataSourceId);
    }
    
    /**
     * Get query logs for a specific user
     */
    @Transactional(readOnly = true)
    public List<QueryLog> getQueryLogsByUsername(String username) {
        return queryLogRepository.findByUsername(username);
    }
    
    /**
     * Get query logs for a data source within a time period
     */
    @Transactional(readOnly = true)
    public List<QueryLog> getQueryLogsByDateRange(Long dataSourceId, LocalDateTime startDate, LocalDateTime endDate) {
        return queryLogRepository.findByDataSourceIdAndExecutedAtBetween(dataSourceId, startDate, endDate);
    }
    
    /**
     * Get recent query logs
     */
    @Transactional(readOnly = true)
    public List<QueryLog> getRecentQueryLogs() {
        return queryLogRepository.findTop10ByOrderByExecutedAtDesc();
    }
}