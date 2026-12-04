package ai.octryx.capisco.audit.controller;

import ai.octryx.capisco.audit.model.AccessLogEntry;
import ai.octryx.capisco.audit.service.AccessLogService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the technical AccessLogEntry: who called which endpoint. The audit record is a separate API
 * ({@code /api/audit-logs}).
 */
@RestController
@RequestMapping("/api/access-log")
@PreAuthorize("hasRole('ADMIN')")
public class AccessLogController {

    private final AccessLogService accessLogService;

    @Autowired
    public AccessLogController(AccessLogService accessLogService) {
        this.accessLogService = accessLogService;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAccessLogEntries(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        
        PageRequest pageRequest = PageRequest.of(page, size, Sort.by("timestamp").descending());
        Page<AccessLogEntry> accessLogPage = accessLogService.findAll(pageRequest);
        
        Map<String, Object> response = new HashMap<>();
        response.put("logs", accessLogPage.getContent());
        response.put("currentPage", accessLogPage.getNumber());
        response.put("totalItems", accessLogPage.getTotalElements());
        response.put("totalPages", accessLogPage.getTotalPages());
        
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AccessLogEntry> getAccessLogById(@PathVariable Long id) {
        return accessLogService.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/user/{username}")
    public ResponseEntity<List<AccessLogEntry>> getAccessLogEntriesByUsername(@PathVariable String username) {
        return ResponseEntity.ok(accessLogService.findByUsername(username));
    }

    @GetMapping("/action/{action}")
    public ResponseEntity<List<AccessLogEntry>> getAccessLogEntriesByAction(@PathVariable String action) {
        return ResponseEntity.ok(accessLogService.findByAction(action));
    }

    @GetMapping("/daterange")
    public ResponseEntity<List<AccessLogEntry>> getAccessLogEntriesByDateRange(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to) {
        
        return ResponseEntity.ok(accessLogService.findByDateRange(from, to));
    }

    @GetMapping("/endpoint")
    public ResponseEntity<List<AccessLogEntry>> getAccessLogEntriesByEndpoint(@RequestParam String endpoint) {
        return ResponseEntity.ok(accessLogService.findByEndpoint(endpoint));
    }

    @GetMapping("/session/{sessionId}")
    public ResponseEntity<List<AccessLogEntry>> getAccessLogEntriesBySession(@PathVariable String sessionId) {
        return ResponseEntity.ok(accessLogService.findBySessionId(sessionId));
    }

    @GetMapping("/search")
    public ResponseEntity<List<AccessLogEntry>> searchAccessLogEntries(
            @RequestParam(required = false) String username,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String endpoint,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime toDate) {
        
        return ResponseEntity.ok(accessLogService.searchAccessLogEntries(
                username, action, endpoint, fromDate, toDate));
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getAuditStatus() {
        Map<String, Object> status = new HashMap<>();
        status.put("enabled", accessLogService.isAuditEnabled());
        return ResponseEntity.ok(status);
    }
}