package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.WorkflowEventWait;
import ai.octryx.capisco.workflow.repository.WorkflowEventWaitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Flows waiting for an event: an event matching name and correlation key continues them at "event",
 * an expired deadline at "timeout".
 */
@Service
public class WorkflowEventWaitService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowEventWaitService.class);

    private final WorkflowEventWaitRepository repository;
    private final WorkflowGraphEngine graphEngine;

    @Autowired(required = false)
    private InstanceRole instanceRole;

    @Autowired(required = false)
    private TaskLease taskLease;

    public WorkflowEventWaitService(WorkflowEventWaitRepository repository,
                                    @Lazy WorkflowGraphEngine graphEngine) {
        this.repository = repository;
        this.graphEngine = graphEngine;
    }

    /** Own transaction, so the wait is findable before an event can arrive. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public WorkflowEventWait register(Long workflowId, Integer workflowVersion, String nodeId,
                                      String eventName, String correlationKey,
                                      LocalDateTime waitUntil, String user, String tenant,
                                      Map<String, Object> contextData,
                                      List<Map<String, Object>> node,
                                      List<Map<String, Object>> edges) {
        WorkflowEventWait wait = new WorkflowEventWait();
        wait.setWaitId(UUID.randomUUID().toString());
        wait.setWorkflowId(workflowId);
        wait.setWorkflowVersion(workflowVersion);
        wait.setNodeId(nodeId);
        wait.setEventName(eventName);
        wait.setCorrelationKey(correlationKey);
        wait.setWaitUntil(waitUntil);
        wait.setCreatedBy(user);
        wait.setTenantId(tenant);
        wait.setContextData(contextData);
        wait.setNodesSnapshot(node);
        wait.setEdgesSnapshot(edges);
        return repository.save(wait);
    }

    /**
     * Continues the matching waits and returns their results. A missing key on either side matches
     * every wait or event of that name.
     */
    public List<Map<String, Object>> publish(String eventName, String correlationKey,
                                            Map<String, Object> payload) {
        List<WorkflowEventWait> waiting = repository
                .findByEventNameAndStatusOrderByIdAsc(eventName, WorkflowEventWait.Status.WAITING);

        List<Map<String, Object>> resumed = new ArrayList<>();
        for (WorkflowEventWait wait : waiting) {
            boolean matches = correlationKey == null || correlationKey.isBlank()
                    || wait.getCorrelationKey() == null || wait.getCorrelationKey().isBlank()
                    || correlationKey.equals(wait.getCorrelationKey());
            if (!matches) continue;

            wait.setStatus(WorkflowEventWait.Status.SIGNALLED);
            wait.setFinishedAt(LocalDateTime.now());
            repository.save(wait);

            resumed.add(resume(wait, "event", payload));
        }
        return resumed;
    }

    @Scheduled(fixedDelayString = "${workflow.eventwait.sweep-ms:30000}")
    public void checkDeadlines() {
        once("WorkflowEventWaitService.checkDeadlines", 30L, this::checkDeadlinesNow);
    }

    /** Called only by the instance holding the lease. */
    void checkDeadlinesNow() {
        List<WorkflowEventWait> expired = repository.findByStatusAndWaitUntilLessThan(
                WorkflowEventWait.Status.WAITING, LocalDateTime.now());
        for (WorkflowEventWait wait : expired) {
            logger.info("Wait {} (event {}) has reached its deadline",
                    wait.getWaitId(), wait.getEventName());
            wait.setStatus(WorkflowEventWait.Status.TIMED_OUT);
            wait.setFinishedAt(LocalDateTime.now());
            repository.save(wait);
            resume(wait, "timeout", Map.of("reason", "timeout"));
        }
    }

    private Map<String, Object> resume(WorkflowEventWait wait, String outcome,
                                           Map<String, Object> payload) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("waitId", wait.getWaitId());
        result.put("workflowId", wait.getWorkflowId());
        result.put("nodeId", wait.getNodeId());
        result.put("handle", outcome);
        try {
            Map<String, Object> contextData = wait.getContextData() == null
                    ? new LinkedHashMap<>() : new LinkedHashMap<>(wait.getContextData());
            // The engine exposes the payload to the flow under "event".
            contextData.put("_eventPayload", payload);

            Map<String, Object> run = graphEngine.resumeFromSuspension(
                    wait.getNodesSnapshot(), wait.getEdgesSnapshot(),
                    wait.getNodeId(), outcome, contextData);
            result.put("success", run.get("success"));
            result.put("status", run.get("status"));
            result.put("summary", run.get("summary"));
            result.put("response", run.get("response"));
        } catch (Exception e) {
            logger.warn("Wait {} could not be resumed: {}",
                    wait.getWaitId(), e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    private void once(String task, long everySeconds, Runnable work) {
        ScheduledOnce.run(instanceRole, taskLease, task, everySeconds, work);
    }

    /** Cancels a wait without continuing the flow, so it never looks as if the event had arrived. */
    public boolean cancel(String waitId) {
        return repository.findByStatusOrderByIdDesc(WorkflowEventWait.Status.WAITING).stream()
                .filter(w -> w.getWaitId().equals(waitId))
                .findFirst()
                .map(w -> {
                    w.setStatus(WorkflowEventWait.Status.CANCELLED);
                    w.setFinishedAt(LocalDateTime.now());
                    repository.save(w);
                    return true;
                }).orElse(false);
    }

    public List<WorkflowEventWait> openWaits() {
        return repository.findByStatusOrderByIdDesc(WorkflowEventWait.Status.WAITING);
    }
}
