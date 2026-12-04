package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.model.JobStatus;
import ai.octryx.capisco.workflow.model.WorkflowEventWait;
import ai.octryx.capisco.workflow.model.WorkflowExecution;
import ai.octryx.capisco.workflow.repository.WorkflowEventWaitRepository;
import ai.octryx.capisco.workflow.repository.WorkflowJobRepository;
import ai.octryx.capisco.workflow.repository.WorkflowExecutionRepository;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Flow monitoring: recent runs, failures with the node and message they failed at, waiting instances and retries.
 */
@RestController
@RequestMapping("/api/workflow-monitor")
public class WorkflowMonitorController {

    private final WorkflowExecutionRepository runs;
    private final WorkflowEventWaitRepository waiting;
    private final WorkflowJobRepository jobs;
    private final WorkflowService workflowService;

    public WorkflowMonitorController(WorkflowExecutionRepository runs,
                                     WorkflowEventWaitRepository waiting,
                                     WorkflowJobRepository jobs,
                                     WorkflowService workflowService) {
        this.runs = runs;
        this.waiting = waiting;
        this.jobs = jobs;
        this.workflowService = workflowService;
    }

    /** Situation over a time window: counts by status plus the failing flows with their latest error. */
    @GetMapping("/overview")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> overview(@RequestParam(defaultValue = "24") int hours) {
        LocalDateTime since = LocalDateTime.now().minusHours(Math.max(hours, 1));
        List<WorkflowExecution> window = runs.findByStartedAtAfterOrderByStartedAtDesc(
                since, PageRequest.of(0, 2000));

        Map<String, Integer> byStatus = new LinkedHashMap<>();
        Map<String, Map<String, Object>> problemFlows = new LinkedHashMap<>();
        long totalDuration = 0;
        int withDuration = 0;

        for (WorkflowExecution run : window) {
            String status = run.getStatus() == null ? "unknown" : run.getStatus();
            byStatus.merge(status, 1, Integer::sum);
            if (run.getDurationMs() != null) {
                totalDuration += run.getDurationMs();
                withDuration++;
            }
            if ("failed".equalsIgnoreCase(status)) {
                String key = run.getWorkflowName() != null
                        ? run.getWorkflowName() : String.valueOf(run.getWorkflowId());
                Map<String, Object> entry = problemFlows.computeIfAbsent(key, k -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("workflowId", run.getWorkflowId());
                    m.put("workflowName", run.getWorkflowName());
                    m.put("failures", 0);
                    return m;
                });
                entry.put("failures", ((Integer) entry.get("failures")) + 1);
                // Runs are newest first, so the first error kept is the latest.
                entry.putIfAbsent("lastError", run.getErrorMessage());
                entry.putIfAbsent("lastFailedNode", lastErrorNode(run));
                entry.putIfAbsent("lastAt", run.getStartedAt());
                entry.putIfAbsent("executionId", run.getExecutionId());
            }
        }

        Map<String, Object> overview = new LinkedHashMap<>();
        overview.put("windowHours", hours);
        overview.put("total", window.size());
        overview.put("byStatus", byStatus);
        overview.put("averageDurationMs", withDuration > 0 ? totalDuration / withDuration : null);
        overview.put("failing", new ArrayList<>(problemFlows.values()));
        // Waiting on an event and on a timer both count.
        overview.put("waiting",
                waiting.findByStatusOrderByIdDesc(WorkflowEventWait.Status.WAITING).size()
                        + jobs.findByStatus(JobStatus.SCHEDULED).size());
        return overview;
    }

    /** Runs, optionally filtered by status. Looking at the failed ones first is the normal case. */
    @GetMapping("/runs")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> runs(@RequestParam(required = false) String status,
                                            @RequestParam(defaultValue = "24") int hours,
                                            @RequestParam(defaultValue = "100") int limit) {
        LocalDateTime since = LocalDateTime.now().minusHours(Math.max(hours, 1));
        var page = PageRequest.of(0, Math.min(Math.max(limit, 1), 500));
        List<WorkflowExecution> hits = status == null || status.isBlank()
                ? runs.findByStartedAtAfterOrderByStartedAtDesc(since, page)
                : runs.findByStatusAndStartedAtAfterOrderByStartedAtDesc(status, since, page);

        List<Map<String, Object>> result = new ArrayList<>();
        for (WorkflowExecution run : hits) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("executionId", run.getExecutionId());
            m.put("workflowId", run.getWorkflowId());
            m.put("workflowName", run.getWorkflowName());
            m.put("workflowVersion", run.getWorkflowVersion());
            m.put("status", run.getStatus());
            m.put("startedAt", run.getStartedAt());
            m.put("durationMs", run.getDurationMs());
            m.put("triggeredBy", run.getTriggeredBy());
            m.put("source", run.getSource());
            m.put("error", run.getErrorMessage());
            m.put("failedNode", lastErrorNode(run));
            m.put("pausedNodeId", run.getPausedNodeId());
            result.add(m);
        }
        return result;
    }

    /** One run in detail - with the whole path, so one can see WHERE it tipped over. */
    @GetMapping("/runs/{executionId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> run(@PathVariable String executionId) {
        return runs.findByExecutionId(executionId).map(run -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("executionId", run.getExecutionId());
            m.put("workflowId", run.getWorkflowId());
            m.put("workflowName", run.getWorkflowName());
            m.put("workflowVersion", run.getWorkflowVersion());
            m.put("status", run.getStatus());
            m.put("startedAt", run.getStartedAt());
            m.put("durationMs", run.getDurationMs());
            m.put("triggeredBy", run.getTriggeredBy());
            m.put("error", run.getErrorMessage());
            m.put("failedNode", lastErrorNode(run));
            m.put("pausedNodeId", run.getPausedNodeId());
            m.put("input", run.getInputData());
            m.put("response", run.getResponseData());
            m.put("executionPath", run.getExecutionPath());
            return ResponseEntity.ok(m);
        }).orElse(ResponseEntity.notFound().build());
    }

    /** Repeats a run with the same inputs as a new run; the old one stays as the record. */
    @PostMapping("/runs/{executionId}/retry")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> retry(@PathVariable String executionId) {
        return runs.findByExecutionId(executionId).map(run -> {
            if (run.getWorkflowId() == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Run has no workflow reference"));
            }
            Map<String, Object> rerunInput = run.getInputData() != null
                    ? new LinkedHashMap<>(run.getInputData()) : new LinkedHashMap<>();
            Map<String, Object> result = workflowService.testWorkflow(run.getWorkflowId(), rerunInput);
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("retriedFrom", executionId);
            response.put("workflowId", run.getWorkflowId());
            response.put("status", result.get("status"));
            response.put("summary", result.get("summary"));
            response.put("response", result.get("response"));
            return ResponseEntity.ok(response);
        }).orElse(ResponseEntity.notFound().build());
    }

    /** The last node with status error in the run's path. */
    private String lastErrorNode(WorkflowExecution run) {
        List<Map<String, Object>> path = run.getExecutionPath();
        if (path == null) return null;
        String last = null;
        for (Map<String, Object> step : path) {
            if ("error".equalsIgnoreCase(String.valueOf(step.get("status")))) {
                last = String.valueOf(step.get("nodeId"));
            }
        }
        return last;
    }
}
