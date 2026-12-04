package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workflow.model.JobStatus;
import ai.octryx.capisco.workflow.model.WorkflowEventWait;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowEventWaitRepository;
import ai.octryx.capisco.workflow.repository.WorkflowJobRepository;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Waiting instances (on an event or a timer) and their deliberate migration to another version.
 * A waiting flow otherwise continues on the version snapshot it was suspended with.
 */
@RestController
@RequestMapping("/api/workflow-instances")
public class WorkflowInstanceController {

    private final WorkflowEventWaitRepository waitRepository;
    private final WorkflowVersionRepository versionRepository;
    private final WorkflowRepository workflowRepository;
    private final WorkflowJobRepository jobRepository;
    private final AuditTrailService auditTrailService;

    public WorkflowInstanceController(WorkflowEventWaitRepository waitRepository,
                                      WorkflowVersionRepository versionRepository,
                                      WorkflowRepository workflowRepository,
                                      WorkflowJobRepository jobRepository,
                                      AuditTrailService auditTrailService) {
        this.waitRepository = waitRepository;
        this.versionRepository = versionRepository;
        this.workflowRepository = workflowRepository;
        this.jobRepository = jobRepository;
        this.auditTrailService = auditTrailService;
    }

    /** Waiting instances, each flagged when outdated and whether it could migrate to the newest version. */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> instances() {
        List<Map<String, Object>> allEntries = new ArrayList<>();

        for (WorkflowEventWait wait : waitRepository
                .findByStatusOrderByIdDesc(WorkflowEventWait.Status.WAITING)) {

            Map<String, Object> row = baseRow("event", wait.getWaitId(),
                    wait.getWorkflowId(), wait.getWorkflowVersion(), wait.getNodeId());
            row.put("eventName", wait.getEventName());
            row.put("correlationKey", wait.getCorrelationKey());
            row.put("waitUntil", wait.getWaitUntil());
            row.put("createdAt", wait.getCreatedAt());
            allEntries.add(row);
        }

        for (WorkflowJob job : jobRepository.findByStatus(JobStatus.SCHEDULED)) {
            Map<String, Object> row = baseRow("timer", job.getJobId(),
                    job.getWorkflowId(), job.getWorkflowVersion(), job.getNodeId());
            row.put("dueAt", job.getScheduledTime());
            row.put("timerMode", job.getTimerMode() != null ? job.getTimerMode().name() : null);
            row.put("createdAt", job.getCreatedAt());
            allEntries.add(row);
        }
        return allEntries;
    }

    private Map<String, Object> baseRow(String kind, String id, Long workflowId,
                                           Integer version, String nodeId) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("kind", kind);
        row.put("waitId", id);
        row.put("workflowId", workflowId);
        row.put("workflowName", workflowRepository.findById(workflowId)
                .map(w -> w.getName()).orElse(null));
        row.put("instanceVersion", version);
        row.put("nodeId", nodeId);

        Integer newest = newestVersion(workflowId);
        row.put("latestVersion", newest);
        boolean stale = newest != null && version != null && newest > version;
        row.put("outdated", stale);
        if (stale) {
            row.put("migratable", nodePresent(workflowId, newest, nodeId));
        }
        return row;
    }

    /** Moves a waiting instance to another version; the node it waits on must exist there. */
    @PostMapping("/{instanceId}/migrate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> migrate(@PathVariable String instanceId,
                                       @RequestBody(required = false) Map<String, Object> body,
                                       Authentication auth) {
        Integer requested = body != null && body.get("targetVersion") instanceof Number n
                ? n.intValue() : null;

        var waitSearch = waitRepository.findByStatusOrderByIdDesc(WorkflowEventWait.Status.WAITING)
                .stream().filter(w -> w.getWaitId().equals(instanceId)).findFirst();
        if (waitSearch.isPresent()) {
            WorkflowEventWait wait = waitSearch.get();
            var check = targetVersion(wait.getWorkflowId(), wait.getWorkflowVersion(),
                    wait.getNodeId(), requested);
            if (check.error != null) {
                return ResponseEntity.badRequest().body(Map.of("error", check.error));
            }
            Integer before = wait.getWorkflowVersion();
            wait.setWorkflowVersion(check.target);
            wait.setNodesSnapshot(check.node);
            wait.setEdgesSnapshot(check.edges);
            waitRepository.save(wait);
            return recordRetry("event", instanceId, wait.getWorkflowId(), before, check.target,
                    wait.getNodeId(), wait.getTenantId(), auth);
        }

        var jobSearch = jobRepository.findByJobId(instanceId)
                .filter(j -> j.getStatus() == JobStatus.SCHEDULED);
        if (jobSearch.isPresent()) {
            WorkflowJob job = jobSearch.get();
            var check = targetVersion(job.getWorkflowId(), job.getWorkflowVersion(),
                    job.getNodeId(), requested);
            if (check.error != null) {
                return ResponseEntity.badRequest().body(Map.of("error", check.error));
            }
            Integer before = job.getWorkflowVersion();
            job.setWorkflowVersion(check.target);
            job.setWorkflowNodesSnapshot(check.node);
            job.setWorkflowEdgesSnapshot(check.edges);
            // The node definition steers the start-up, so it moves along with the graph.
            check.node.stream()
                    .filter(k -> job.getNodeId().equals(String.valueOf(k.get("id"))))
                    .findFirst()
                    .ifPresent(job::setNodeDefinitionSnapshot);
            jobRepository.save(job);
            return recordRetry("timer", instanceId, job.getWorkflowId(), before, check.target,
                    job.getNodeId(), null, auth);
        }

        return ResponseEntity.notFound().build();
    }

    /** Either a reason why not, or the target version with its graph. */
    private static final class TargetVersion {
        String error;
        Integer target;
        List<Map<String, Object>> node = List.of();
        List<Map<String, Object>> edges = List.of();
    }

    private TargetVersion targetVersion(Long workflowId, Integer current, String nodeId, Integer requested) {
        TargetVersion e = new TargetVersion();
        e.target = requested != null ? requested : newestVersion(workflowId);
        if (e.target == null) {
            e.error = "No published version to migrate to";
            return e;
        }
        if (e.target.equals(current)) {
            e.error = "The instance is already on version " + e.target;
            return e;
        }
        var version = versionRepository.findByWorkflowIdAndVersion(workflowId, e.target);
        if (version.isEmpty()) {
            e.error = "Version " + e.target + " does not exist";
            return e;
        }
        e.node = asList(version.get().getNodesData());
        e.edges = asList(version.get().getEdgesData());
        boolean present = e.node.stream()
                .anyMatch(k -> nodeId.equals(String.valueOf(k.get("id"))));
        if (!present) {
            e.error = "Version " + e.target + " has no node '" + nodeId
                    + "' - the instance would have nowhere to resume";
        }
        return e;
    }

    /** A migration changes a running operation, so it is audited. */
    private ResponseEntity<?> recordRetry(String kind, String id, Long workflowId, Integer before,
                                      Integer target, String nodeId, String tenantId, Authentication auth) {
        auditTrailService.writeAuditEntry(
                "WORKFLOW_INSTANCE_MIGRATED", "WORKFLOW_INSTANCE", id,
                kind + ": from version " + before + " to " + target + ", node " + nodeId,
                "SUCCESS", workflowId, null, target, nodeId,
                auth != null ? auth.getName() : null, tenantId);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("kind", kind);
        response.put("waitId", id);
        response.put("fromVersion", before);
        response.put("toVersion", target);
        response.put("nodeId", nodeId);
        return ResponseEntity.ok(response);
    }

    private Integer newestVersion(Long workflowId) {
        return versionRepository.findByWorkflowIdOrderByVersionDesc(workflowId).stream()
                .filter(v -> !v.isDraft())
                .map(WorkflowVersion::getVersion)
                .findFirst().orElse(null);
    }

    private boolean nodePresent(Long workflowId, Integer version, String nodeId) {
        return versionRepository.findByWorkflowIdAndVersion(workflowId, version)
                .map(v -> asList(v.getNodesData()).stream()
                        .anyMatch(k -> nodeId.equals(String.valueOf(k.get("id")))))
                .orElse(false);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> asList(Object raw) {
        return raw instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
    }
}
