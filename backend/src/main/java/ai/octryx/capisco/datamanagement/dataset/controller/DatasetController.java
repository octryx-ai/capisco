package ai.octryx.capisco.datamanagement.dataset.controller;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetMetricDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetColumnDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.service.QueryErrorDiagnosis;
import ai.octryx.capisco.datamanagement.dataset.service.QueryInterruptionException;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetService;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/datasets")
public class DatasetController {

    private final DatasetService datasetService;
    private final DatasetQueryService queryService;
    private final ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService pageAccess;

    @Autowired
    public DatasetController(DatasetService datasetService, DatasetQueryService queryService,
                             ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService pageAccess) {
        this.datasetService = datasetService;
        this.queryService = queryService;
        this.pageAccess = pageAccess;
    }
    
    private ai.octryx.capisco.privacy.PersonalDataMasking masking;

    /** Optional so that plain unit tests can build the controller; in the application it is always there. */
    @Autowired(required = false)
    void setMasking(ai.octryx.capisco.privacy.PersonalDataMasking masking) {
        this.masking = masking;
    }

    @GetMapping
    @PreAuthorize(WorkspaceAccess.MAY_READ_OR_BUILD)
    public ResponseEntity<List<DatasetDTO>> getAllDatasets(@RequestParam(required = false) Long workspaceId) {
        return ResponseEntity.ok(datasetService.getAllDatasets(workspaceId));
    }
    
    @GetMapping("/{id}")
    @PreAuthorize(WorkspaceAccess.MAY_READ_OR_BUILD)
    public ResponseEntity<DatasetDTO> getDatasetById(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(datasetService.getDatasetById(id));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }
    
    @PostMapping
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> createDataset(@Valid @RequestBody DatasetDTO datasetDTO) {
        try {
            DatasetDTO created = datasetService.createDataset(datasetDTO);
            return new ResponseEntity<>(created, HttpStatus.CREATED);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error creating dataset: " + e.getMessage());
        }
    }
    
    @PutMapping("/{id}")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> updateDataset(@PathVariable Long id, @Valid @RequestBody DatasetDTO datasetDTO) {
        try {
            DatasetDTO updated = datasetService.updateDataset(id, datasetDTO);
            return ResponseEntity.ok(updated);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error updating dataset: " + e.getMessage());
        }
    }
    
    @DeleteMapping("/{id}")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> deleteDataset(@PathVariable Long id) {
        try {
            datasetService.deleteDataset(id);
            return ResponseEntity.noContent().build();
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    @PatchMapping("/{id}/columns")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateColumnStatus(
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload) {
        try {
            @SuppressWarnings("unchecked")
            List<Long> columnIds = (List<Long>) payload.get("columnIds");
            Boolean active = (Boolean) payload.get("active");
            
            if (columnIds == null || active == null) {
                return ResponseEntity.badRequest().body("columnIds and active are required");
            }
            
            return ResponseEntity.ok(datasetService.updateColumnStatus(id, columnIds, active));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error updating column status: " + e.getMessage());
        }
    }
    
    @PostMapping("/{id}/metrics")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createMetric(
            @PathVariable Long id,
            @Valid @RequestBody DatasetMetricDTO metricDTO) {
        try {
            return ResponseEntity.ok(datasetService.createMetric(id, metricDTO));
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error creating metric: " + e.getMessage());
        }
    }
    
    /**
     * Get all active columns for a dataset
     */
    @GetMapping("/{id}/columns/active")
    @PreAuthorize("hasRole('USER') or hasRole('ADMIN')")
    public ResponseEntity<?> getActiveColumns(@PathVariable Long id) {
        try {
            List<DatasetColumnDTO> columns = queryService.getActiveColumns(id);
            return ResponseEntity.ok(columns);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Error retrieving active columns: " + e.getMessage());
        }
    }
    
    /**
     * Execute free SQL on a dataset - administrators only. Page editors and viewers read through the page's
     * registered statements (POST /api/appbuilder/v2/pages/{id}/run).
     */
    @PostMapping("/{id}/query")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> executeQuery(
            @PathVariable Long id,
            @Valid @RequestBody QueryRequestDTO queryRequest) {
        if (!pageAccess.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Free SQL is for administrators only; pages read through their registered statements.");
        }
        try {
            QueryResultDTO result = queryService.executeQuery(id, queryRequest);
            // with masking on, the builder sees the preview as the page's users will
            if (masking != null) {
                result = masking.maskDatasetAnswer(id, queryRequest.getQuery(), queryRequest.getPageId(), result);
            }
            return ResponseEntity.ok(result);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (org.springframework.security.access.AccessDeniedException e) {
            // A missing permission is not a server error: the RestExceptionHandler returns 403 with an i18n key.
            throw e;
        } catch (Exception e) {
            return queryFailure(e);
        }
    }

    /** The answer to a statement the database or the time budget stopped. */
    public static ResponseEntity<?> queryFailure(Exception e) {
        // A query the tenant separation cannot limit is refused for a restricted caller: that is a permission answer,
        // not a server error.
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof ai.octryx.capisco.tenant.UnfilterableQueryException refused) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                        "error", String.valueOf(refused.getMessage()), "errorKey", "query.tenantUnfilterable",
                        "code", "TENANT_UNFILTERABLE"));
            }
        }
        var interruption = QueryInterruptionException.diagnose(e, 0, 0);
        if (interruption.isPresent()) {
            var d = interruption.get();
            var status = d.code() == QueryInterruptionException.Code.QUERY_TIMEOUT
                    ? HttpStatus.REQUEST_TIMEOUT : HttpStatus.CONFLICT;
            return ResponseEntity.status(status).body(Map.of(
                    "error", d.message(), "errorKey", d.errorKey(), "kind", d.code().name(), "code", d.code().name(),
                    "sqlState", d.sqlState(), "timeoutMs", d.budgetMs(), "elapsedMs", d.elapsedMs()));
        }
        return QueryErrorDiagnosis.interpret(e)
                .map(d -> ResponseEntity.unprocessableEntity().body((Object) Map.of(
                        "error", d.message(),
                        "errorKey", d.i18nKey(),
                        "kind", d.kind().name(),
                        "identifier", d.identifier() == null ? "" : d.identifier(),
                        "sqlState", d.sqlState(),
                        "databaseMessage", d.databaseMessage() == null ? "" : d.databaseMessage())))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                        .body(e.getMessage() != null && e.getMessage().startsWith("Query execution failed: ")
                                ? e.getMessage() : "Query execution failed: " + e.getMessage()));
    }
}
