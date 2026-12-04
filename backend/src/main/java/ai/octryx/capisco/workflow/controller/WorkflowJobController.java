package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.repository.WorkflowJobRepository;
import ai.octryx.capisco.workflow.service.WorkflowJobQueueService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST API for the workflow job queue: inspect scheduled/running jobs,
 * cancel jobs and query queue statistics.
 */
@RestController
@RequestMapping("/api/workflow/jobs")
@PreAuthorize("hasRole('ADMIN')")
public class WorkflowJobController {

    private final WorkflowJobQueueService jobQueueService;
    private final WorkflowJobRepository jobRepository;

    public WorkflowJobController(WorkflowJobQueueService jobQueueService,
                                 WorkflowJobRepository jobRepository) {
        this.jobQueueService = jobQueueService;
        this.jobRepository = jobRepository;
    }

    /** Jobs of a specific workflow (newest first). */
    @GetMapping("/workflow/{workflowId}")
    public ResponseEntity<List<WorkflowJob>> getJobsForWorkflow(@PathVariable Long workflowId) {
        return ResponseEntity.ok(jobRepository.findByWorkflowIdOrderByCreatedAtDesc(workflowId));
    }

    /** A single job by its job ID. */
    @GetMapping("/{jobId}")
    public ResponseEntity<?> getJob(@PathVariable String jobId) {
        return jobRepository.findByJobId(jobId)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Queue statistics (counts per status). */
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats() {
        return ResponseEntity.ok(jobQueueService.getQueueStats());
    }

    /** Cancel a scheduled job. */
    @PostMapping("/{jobId}/cancel")
    public ResponseEntity<Map<String, Object>> cancelJob(@PathVariable String jobId,
                                                         Authentication authentication) {
        boolean ok = jobQueueService.cancelJob(jobId, authentication.getName());
        if (!ok) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Job not found or not cancellable"));
        }
        return ResponseEntity.ok(Map.of("success", true, "jobId", jobId, "status", "CANCELLED"));
    }
}
