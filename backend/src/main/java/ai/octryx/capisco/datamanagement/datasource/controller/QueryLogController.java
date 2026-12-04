package ai.octryx.capisco.datamanagement.datasource.controller;

import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.service.QueryLogService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/query-logs")
@PreAuthorize("hasRole('ADMIN')") // Restrict to admin users
public class QueryLogController {

    private final QueryLogService queryLogService;
    
    @Autowired
    public QueryLogController(QueryLogService queryLogService) {
        this.queryLogService = queryLogService;
    }
    
    @GetMapping
    public ResponseEntity<List<QueryLog>> getAllQueryLogs() {
        return ResponseEntity.ok(queryLogService.getAllQueryLogs());
    }
    
    @GetMapping("/recent")
    public ResponseEntity<List<QueryLog>> getRecentQueryLogs() {
        return ResponseEntity.ok(queryLogService.getRecentQueryLogs());
    }
    
    @GetMapping("/datasource/{dataSourceId}")
    public ResponseEntity<List<QueryLog>> getQueryLogsByDataSource(@PathVariable Long dataSourceId) {
        return ResponseEntity.ok(queryLogService.getQueryLogsByDataSource(dataSourceId));
    }
    
    @GetMapping("/user/{username}")
    public ResponseEntity<List<QueryLog>> getQueryLogsByUsername(@PathVariable String username) {
        return ResponseEntity.ok(queryLogService.getQueryLogsByUsername(username));
    }
    
    @GetMapping("/datasource/{dataSourceId}/daterange")
    public ResponseEntity<List<QueryLog>> getQueryLogsByDateRange(
            @PathVariable Long dataSourceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate) {
        return ResponseEntity.ok(queryLogService.getQueryLogsByDateRange(dataSourceId, startDate, endDate));
    }
}