package ai.octryx.capisco.audit.controller;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.repository.AuditLogEntryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * Read API for the entity-level audit trail. Admin only.
 */
@RestController
@RequestMapping("/api/audit-logs")
@PreAuthorize("hasRole('ADMIN')")
public class AuditTrailController {

    private final AuditLogEntryRepository repository;
    private final AuditTrailService auditTrailService;

    public AuditTrailController(AuditLogEntryRepository repository,
                                AuditTrailService auditTrailService) {
        this.auditTrailService = auditTrailService;
        this.repository = repository;
    }

    /**
     * List audit log entries, newest first, with optional filters.
     *
     * GET /api/audit-logs?page=0&size=50&entityType=&username=
     */
    /** Recompute the audit chain and report the first entry at which it no longer matches. */
    @GetMapping("/verify")
    public java.util.Map<String, Object> verifyChain() {
        return auditTrailService.verifyChain();
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAccessLogEntries(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String username) {

        PageRequest pageRequest = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 500),
                Sort.by("timestamp").descending());
        Page<AuditLogEntry> result = repository.search(
                blankToNull(entityType), blankToNull(username), pageRequest);

        Map<String, Object> response = new HashMap<>();
        response.put("content", result.getContent());
        response.put("totalElements", result.getTotalElements());
        response.put("page", result.getNumber());
        response.put("size", result.getSize());
        return ResponseEntity.ok(response);
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
