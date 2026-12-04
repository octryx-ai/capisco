package ai.octryx.capisco.datamanagement.datasource.controller;

import ai.octryx.capisco.datamanagement.datasource.service.QueueService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Send and receive path for queue data sources (SQS). */
@RestController
@RequestMapping("/api/datasources/{id}/queue")
public class QueueController {

    private final QueueService service;

    public QueueController(QueueService service) {
        this.service = service;
    }

    @PostMapping("/send")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> send(@PathVariable Long id, @RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(service.send(id, request));
    }

    @PostMapping("/receive")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> receive(@PathVariable Long id, @RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(service.receive(id, request));
    }

    @GetMapping("/ping")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> ping(@PathVariable Long id) {
        return ResponseEntity.ok(service.pingDataSource(service.load(id)));
    }
}
