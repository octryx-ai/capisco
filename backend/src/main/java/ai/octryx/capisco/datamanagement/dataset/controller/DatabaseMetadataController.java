package ai.octryx.capisco.datamanagement.dataset.controller;

import ai.octryx.capisco.datamanagement.dataset.service.DatabaseMetadataService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/database-metadata")
@PreAuthorize("hasRole('ADMIN')") // Restrict to admin users
public class DatabaseMetadataController {
    
    private static final Logger logger = LoggerFactory.getLogger(DatabaseMetadataController.class);
    private final DatabaseMetadataService metadataService;
    
    @Autowired
    public DatabaseMetadataController(DatabaseMetadataService metadataService) {
        this.metadataService = metadataService;
    }
    
    @PostMapping("/datasources/{id}/tables")
    public ResponseEntity<?> getTables(
            @PathVariable("id") Long dataSourceId,
            @RequestBody(required = false) Map<String, String> passwordData) {
        try {
            String password = null;
            if (passwordData != null) {
                password = passwordData.get("password");
            }
            
            List<Map<String, Object>> tables = metadataService.getTables(dataSourceId, password);
            return ResponseEntity.ok(tables);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving tables: " + e.getMessage());
        }
    }
    
    @PostMapping("/datasources/{id}/tables/{tableName}/columns")
    public ResponseEntity<?> getTableColumns(
            @PathVariable("id") Long dataSourceId,
            @PathVariable String tableName,
            @RequestParam(required = false) String schema,
            @RequestBody(required = false) Map<String, String> passwordData) {
        try {
            String password = null;
            if (passwordData != null) {
                password = passwordData.get("password");
            }
            
            List<Map<String, Object>> columns = metadataService.getTableColumns(dataSourceId, schema, tableName, password);
            return ResponseEntity.ok(columns);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving columns: " + e.getMessage());
        }
    }
    
    /**
     * Column names of the source, sorted by how many tables they occur in - the pick list for the
     * tenant column.
     */
    @PostMapping("/datasources/{id}/tenant-column-candidates")
    public ResponseEntity<?> getTenantColumnCandidates(
            @PathVariable("id") Long dataSourceId,
            @RequestBody(required = false) Map<String, String> passwordData) {
        try {
            String password = passwordData != null ? passwordData.get("password") : null;
            return ResponseEntity.ok(metadataService.getTenantColumnCandidates(dataSourceId, password));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            logger.warn("Tenant column suggestions for data source {} not readable", dataSourceId, e);
            return ResponseEntity.ok(List.of());
        }
    }

    @PostMapping("/datasources/{id}/query/columns")
    public ResponseEntity<?> getQueryColumns(
            @PathVariable("id") Long dataSourceId,
            @RequestBody Map<String, Object> payload) {
        try {
            String query = (String) payload.get("query");
            String password = (String) payload.get("password");
            
            if (query == null) {
                return ResponseEntity.badRequest().body("Query is required");
            }
            
            List<Map<String, Object>> columns = metadataService.getQueryColumns(dataSourceId, query, password);
            return ResponseEntity.ok(columns);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving columns from query: " + e.getMessage());
        }
    }
    
    @PostMapping("/datasources/{id}/query/validate")
    public ResponseEntity<?> validateQuery(
            @PathVariable("id") Long dataSourceId,
            @RequestBody Map<String, Object> payload) {
        try {
            String query = (String) payload.get("query");
            String password = (String) payload.get("password");
            
            if (query == null) {
                return ResponseEntity.badRequest().body("Query is required");
            }
            
            Map<String, Object> result = metadataService.validateQuery(dataSourceId, query, password);
            return ResponseEntity.ok(result);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error validating query: " + e.getMessage());
        }
    }
    
    @PostMapping("/datasources/common-tables")
    public ResponseEntity<?> getCommonTables(
            @RequestBody Map<String, Object> payload) {
        try {
            @SuppressWarnings("unchecked")
            List<Object> dataSourceIdsRaw = (List<Object>) payload.get("dataSourceIds");
            String password = (String) payload.get("password");
            
            if (dataSourceIdsRaw == null || dataSourceIdsRaw.isEmpty()) {
                return ResponseEntity.badRequest().body("DataSource IDs are required");
            }
            
            // Convert to Long list (handle both Integer and String input)
            List<Long> dataSourceIds = dataSourceIdsRaw.stream()
                    .map(id -> {
                        if (id instanceof Number) {
                            return ((Number) id).longValue();
                        } else {
                            return Long.parseLong(id.toString());
                        }
                    })
                    .toList();
            
            List<Map<String, Object>> tables = metadataService.getCommonTables(dataSourceIds, password);
            return ResponseEntity.ok(tables);
        } catch (Exception e) {
            logger.error("Error retrieving common tables", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving common tables: " + e.getMessage());
        }
    }
    
    @PostMapping("/datasources/merged-columns")
    public ResponseEntity<?> getMergedTableColumns(
            @RequestBody Map<String, Object> payload) {
        try {
            @SuppressWarnings("unchecked")
            List<Object> dataSourceIdsRaw = (List<Object>) payload.get("dataSourceIds");
            String tableName = (String) payload.get("tableName");
            String schema = (String) payload.get("schema");
            String password = (String) payload.get("password");
            
            if (dataSourceIdsRaw == null || dataSourceIdsRaw.isEmpty()) {
                return ResponseEntity.badRequest().body("DataSource IDs are required");
            }
            
            if (tableName == null) {
                return ResponseEntity.badRequest().body("Table name is required");
            }
            
            // Convert to Long list (handle both Integer and String input)
            List<Long> dataSourceIds = dataSourceIdsRaw.stream()
                    .map(id -> {
                        if (id instanceof Number) {
                            return ((Number) id).longValue();
                        } else {
                            return Long.parseLong(id.toString());
                        }
                    })
                    .toList();
            
            List<Map<String, Object>> columns = metadataService.getMergedTableColumns(dataSourceIds, schema, tableName, password);
            return ResponseEntity.ok(columns);
        } catch (Exception e) {
            logger.error("Error retrieving merged columns", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving merged columns: " + e.getMessage());
        }
    }
}
