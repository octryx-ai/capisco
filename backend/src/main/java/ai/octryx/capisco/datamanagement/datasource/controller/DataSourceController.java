package ai.octryx.capisco.datamanagement.datasource.controller;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.datamanagement.datasource.dto.DataSourceDTO;
import ai.octryx.capisco.datamanagement.datasource.service.DataSourceReferences;
import ai.octryx.capisco.datamanagement.datasource.service.DataSourceService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Management of the data sources. ADMIN throughout: even the read response contains host, database,
 * schema and user of the connected systems - that is not business data but a blueprint of the
 * network.
 */
@RestController
@RequestMapping("/api/datasources")
@PreAuthorize("hasRole('ADMIN')")
public class DataSourceController {

    private final DataSourceService dataSourceService;
    private final AuditTrailService auditTrailService;

    @Autowired
    public DataSourceController(DataSourceService dataSourceService, AuditTrailService auditTrailService) {
        this.dataSourceService = dataSourceService;
        this.auditTrailService = auditTrailService;
    }
    
    @GetMapping
    public ResponseEntity<List<DataSourceDTO>> getAllDataSources() {
        return ResponseEntity.ok(dataSourceService.getAllDataSources());
    }
    
    @GetMapping("/{id}")
    public ResponseEntity<DataSourceDTO> getDataSourceById(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(dataSourceService.getDataSourceById(id));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }
    
    @PostMapping
    public ResponseEntity<?> createDataSource(@Valid @RequestBody DataSourceDTO dataSourceDTO) {
        try {
            DataSourceDTO created = dataSourceService.createDataSource(dataSourceDTO);
            auditTrailService.record("CREATE", "DATASOURCE", String.valueOf(created.getId()),
                    "Created datasource '" + created.getName() + "'");
            return new ResponseEntity<>(created, HttpStatus.CREATED);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error creating datasource: " + e.getMessage());
        }
    }
    
    @PutMapping("/{id}")
    public ResponseEntity<?> updateDataSource(
            @PathVariable Long id, 
            @Valid @RequestBody DataSourceDTO dataSourceDTO) {
        try {
            DataSourceDTO updated = dataSourceService.updateDataSource(id, dataSourceDTO);
            auditTrailService.record("UPDATE", "DATASOURCE", String.valueOf(id),
                    "Updated datasource '" + updated.getName() + "'");
            return ResponseEntity.ok(updated);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error updating datasource: " + e.getMessage());
        }
    }
    
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteDataSource(@PathVariable Long id) {
        try {
            dataSourceService.deleteDataSource(id);
            auditTrailService.record("DELETE", "DATASOURCE", String.valueOf(id),
                    "Deleted datasource with ID " + id);
            return ResponseEntity.noContent().build();
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (DataSourceReferences.DataSourceInUseException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", e.getMessage(), "usedBy", e.getUsedBy()));
        }
    }
    
    @PostMapping("/test-connection")
    public ResponseEntity<Map<String, Object>> testConnection(
            @Valid @RequestBody DataSourceDTO dataSourceDTO) {
        Map<String, Object> result = dataSourceService.testConnection(dataSourceDTO);
        return ResponseEntity.ok(result);
    }
    
    @PostMapping("/{id}/test-connection")
    public ResponseEntity<Map<String, Object>> testExistingConnection(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> passwordData) {
        try {
            // Extract password from request body if provided
            String password = null;
            if (passwordData != null) {
                password = passwordData.get("password");
            }
            
            // Test connection with existing data source, using stored password if none provided
            Map<String, Object> result = dataSourceService.testExistingConnection(id, password);
            return ResponseEntity.ok(result);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of(
                            "success", false,
                            "message", "Error testing connection: " + e.getMessage()
                    ));
        }
    }
}
