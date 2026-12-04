package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workflow.dto.WorkflowDTO;
import ai.octryx.capisco.workflow.dto.WorkflowRequest;
import ai.octryx.capisco.workflow.dto.WorkflowVersionDTO;
import ai.octryx.capisco.workflow.service.WorkflowService;
import ai.octryx.capisco.workflow.service.WorkflowStartDeniedException;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Workflow definitions, versions and test runs; building and testing is ADMIN work.
 * Only the list (name lookup for pages) and /{id}/execute (a user pressing a button) are open to USER.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/workflows")
public class WorkflowController {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowController.class);

    private final WorkflowService workflowService;
    private final AuditTrailService auditTrailService;

    @Autowired
    public WorkflowController(WorkflowService workflowService, AuditTrailService auditTrailService) {
        this.workflowService = workflowService;
        this.auditTrailService = auditTrailService;
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping
    public ResponseEntity<List<WorkflowDTO>> getAllWorkflows() {
        logger.info("REST request to get all workflows");
        return ResponseEntity.ok(workflowService.getAllWorkflows());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}")
    public ResponseEntity<WorkflowDTO> getWorkflow(@PathVariable Long id) {
        logger.info("REST request to get workflow with ID: {}", id);
        try {
            return ResponseEntity.ok(workflowService.getWorkflowById(id));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}/version/{version}")
    public ResponseEntity<WorkflowVersionDTO> getWorkflowVersion(
            @PathVariable Long id,
            @PathVariable Integer version) {
        logger.info("REST request to get version {} of workflow with ID: {}", version, id);
        try {
            return ResponseEntity.ok(workflowService.getWorkflowVersionDetails(id, version));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}/version/current")
    public ResponseEntity<WorkflowVersionDTO> getCurrentWorkflowVersion(@PathVariable Long id) {
        logger.info("REST request to get current version of workflow with ID: {}", id);
        try {
            return ResponseEntity.ok(workflowService.getWorkflowVersionDetails(id, null));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}/version/draft")
    public ResponseEntity<WorkflowVersionDTO> getDraftWorkflowVersion(@PathVariable Long id) {
        logger.info("REST request to get draft version of workflow with ID: {}", id);
        try {
            return ResponseEntity.ok(workflowService.getWorkflowDraft(id));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}/versions")
    public ResponseEntity<List<WorkflowVersionDTO>> getWorkflowVersions(@PathVariable Long id) {
        logger.info("REST request to get all versions of workflow with ID: {}", id);
        try {
            return ResponseEntity.ok(workflowService.getWorkflowVersions(id));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<?> createWorkflow(@Valid @RequestBody WorkflowRequest request) {
        logger.info("REST request to create a new workflow");
        try {
            WorkflowDTO result = workflowService.createWorkflow(request);
            auditTrailService.record("CREATE", "WORKFLOW", String.valueOf(result.getId()),
                    "Created workflow '" + result.getName() + "'");
            return ResponseEntity.status(HttpStatus.CREATED).body(result);
        } catch (IllegalArgumentException e) {
            return badRequest(e);
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<?> updateWorkflow(
            @PathVariable Long id,
            @Valid @RequestBody WorkflowRequest request) {
        logger.info("REST request to update workflow with ID: {}", id);
        try {
            WorkflowDTO result = workflowService.updateWorkflow(id, request);
            auditTrailService.record("UPDATE", "WORKFLOW", String.valueOf(id),
                    "Updated workflow '" + result.getName() + "'");
            return ResponseEntity.ok(result);
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return badRequest(e);
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/publish")
    public ResponseEntity<?> publishWorkflowDraft(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> publishRequest) {
        logger.info("REST request to publish draft version of workflow with ID: {}", id);
        
        String comment = publishRequest != null ? publishRequest.get("comment") : null;
        
        try {
            WorkflowDTO result = workflowService.publishDraft(id, comment);
            return ResponseEntity.ok(result);
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return badRequest(e);
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/toggle-status")
    public ResponseEntity<?> toggleWorkflowStatus(@PathVariable Long id) {
        logger.info("REST request to toggle status of workflow with ID: {}", id);
        try {
            WorkflowDTO result = workflowService.toggleWorkflowStatus(id);
            return ResponseEntity.ok(result);
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteWorkflow(@PathVariable Long id) {
        logger.info("REST request to delete workflow with ID: {}", id);
        try {
            workflowService.deleteWorkflow(id);
            auditTrailService.record("DELETE", "WORKFLOW", String.valueOf(id),
                    "Deleted workflow with ID " + id);
            return ResponseEntity.noContent().build();
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/test")
    public ResponseEntity<?> testWorkflow(@PathVariable Long id, @RequestBody Map<String, Object> inputData) {
        logger.info("REST request to test workflow with ID: {}", id);
        try {
            Map<String, Object> result = workflowService.testWorkflow(id, inputData);
            logger.debug("Workflow test result: {}", result);
            return ResponseEntity.ok(result);
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (Exception e) {
            logger.error("Error testing workflow: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /** Runtime execution: a disabled flow does not start, and only the published version runs. */
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @PostMapping("/{id}/execute")
    public ResponseEntity<?> executeWorkflow(@PathVariable Long id, @RequestBody Map<String, Object> inputData) {
        logger.info("REST request to execute workflow with ID: {}", id);
        try {
            WorkflowDTO workflow = workflowService.getWorkflowById(id);
            if (!workflow.isActive()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "error", "Workflow '" + workflow.getName() + "' is not active"));
            }
            return ResponseEntity.ok(workflowService.testWorkflow(id, ClientRunInput.withoutControlKeys(inputData)));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (Exception e) {
            logger.error("Error executing workflow: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/test-draft")
    public ResponseEntity<?> testDraftWorkflow(@PathVariable Long id, @RequestBody Map<String, Object> inputData) {
        logger.info("REST request to test draft workflow with ID: {}", id);
        try {
            Map<String, Object> result = workflowService.testWorkflow(id, inputData, true);
            logger.debug("Draft workflow test result: {}", result);
            return ResponseEntity.ok(result);
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (Exception e) {
            logger.error("Error testing draft workflow: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(Map.of(
                "error", e.getMessage(),
                "errorDetail", e instanceof EntityNotFoundException ? "No draft available" : "Execution error"
            ));
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/test/{version}")
    public ResponseEntity<?> testSpecificVersion(@PathVariable Long id, @PathVariable Integer version, @RequestBody Map<String, Object> inputData) {
        logger.info("REST request to test workflow with ID: {} and version: {}", id, version);
        try {
            Map<String, Object> result = workflowService.testWorkflowVersion(id, version, inputData);
            logger.debug("Specific version workflow test result: {}", result);
            return ResponseEntity.ok(result);
        } catch (EntityNotFoundException e) {
            logger.error("Workflow version not found: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (Exception e) {
            logger.error("Error testing workflow version: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    private static ResponseEntity<Map<String, String>> badRequest(IllegalArgumentException e) {
        Map<String, String> errors = new HashMap<>();
        errors.put("message", e.getMessage());
        return ResponseEntity.badRequest().body(errors);
    }
}
