package ai.octryx.capisco.datamanagement.dataset.controller;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetWriteService;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Write path for datasets (form builder/CRUD).
 * Body: { "operation": "INSERT"|"UPDATE"|"DELETE", "table": "...",
 *         "values": {column: value}, "where": {column: value} }
 */
@RestController
@RequestMapping("/api/datasets")
public class DatasetWriteController {

    private static final Logger logger = LoggerFactory.getLogger(DatasetWriteController.class);

    private final DatasetWriteService writeService;

    @Autowired
    public DatasetWriteController(DatasetWriteService writeService) {
        this.writeService = writeService;
    }

    @PostMapping("/{id}/write")
    @PreAuthorize("hasRole('USER') or hasRole('ADMIN')")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> write(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        try {
            String operation = body.get("operation") != null ? String.valueOf(body.get("operation")) : null;
            String table = body.get("table") != null ? String.valueOf(body.get("table")) : null;
            Map<String, Object> values = body.get("values") instanceof Map ? (Map<String, Object>) body.get("values") : null;
            Map<String, Object> where = body.get("where") instanceof Map ? (Map<String, Object>) body.get("where") : null;
            return ResponseEntity.ok(writeService.write(id, operation, table, values, where));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (org.springframework.security.access.AccessDeniedException e) {
            // Approval policy -> 403 through the RestExceptionHandler, not a 500
            throw e;
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        } catch (Exception e) {
            logger.error("Dataset write failed: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "The write failed: " + e.getMessage()));
        }
    }
}
