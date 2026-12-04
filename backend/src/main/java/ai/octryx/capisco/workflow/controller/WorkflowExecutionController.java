package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.repository.WorkflowExecutionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * REST API for the workflow execution history.
 */
@RestController
@RequestMapping("/api/workflow/executions")
@PreAuthorize("hasRole('ADMIN')")
public class WorkflowExecutionController {

    private final WorkflowExecutionRepository repository;

    public WorkflowExecutionController(WorkflowExecutionRepository repository) {
        this.repository = repository;
    }

    /** Most recent runs (optionally filtered by status). */
    @GetMapping
    public ResponseEntity<?> recent(@RequestParam(defaultValue = "50") int limit,
                                    @RequestParam(required = false) String status) {
        PageRequest page = PageRequest.of(0, Math.min(Math.max(limit, 1), 500));
        return ResponseEntity.ok(status != null && !status.isBlank()
                ? repository.findByStatusOrderByStartedAtDesc(status, page)
                : repository.findAllByOrderByStartedAtDesc(page));
    }

    /** Runs of one workflow. */
    @GetMapping("/workflow/{workflowId}")
    public ResponseEntity<?> byWorkflow(@PathVariable Long workflowId,
                                        @RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok(repository.findByWorkflowIdOrderByStartedAtDesc(
                workflowId, PageRequest.of(0, Math.min(Math.max(limit, 1), 500))));
    }

    /** A single run including its execution path. */
    @GetMapping("/{executionId}")
    public ResponseEntity<?> byId(@PathVariable String executionId) {
        return repository.findByExecutionId(executionId)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
