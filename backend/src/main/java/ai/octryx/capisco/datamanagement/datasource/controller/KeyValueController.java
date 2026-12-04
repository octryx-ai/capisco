package ai.octryx.capisco.datamanagement.datasource.controller;

import ai.octryx.capisco.datamanagement.datasource.service.KeyValueService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Read and write path for key-value data sources (REDIS, DYNAMODB). */
@RestController
@RequestMapping("/api/datasources/{id}/kv")
public class KeyValueController {

    private final KeyValueService service;

    public KeyValueController(KeyValueService service) {
        this.service = service;
    }

    @PostMapping("/read")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> read(@PathVariable Long id, @RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(service.read(id, request));
    }

    @PostMapping("/write")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> write(@PathVariable Long id, @RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(service.write(id, request));
    }

    @GetMapping("/ping")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> ping(@PathVariable Long id) {
        return ResponseEntity.ok(service.ping(id));
    }
}
