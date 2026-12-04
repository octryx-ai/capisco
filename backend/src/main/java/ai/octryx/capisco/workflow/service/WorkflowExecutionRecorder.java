package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowExecution;
import ai.octryx.capisco.workflow.repository.WorkflowExecutionRepository;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Writes runs into the execution history in a transaction of its own, so a failing log never fails the run. */
@Component
class WorkflowExecutionRecorder {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowExecutionRecorder.class);

    private final WorkflowRepository workflowRepository;
    private final WorkflowExecutionRepository executionRepository;
    private final PlatformTransactionManager transactionManager;

    WorkflowExecutionRecorder(WorkflowRepository workflowRepository, WorkflowExecutionRepository executionRepository,
                              PlatformTransactionManager transactionManager) {
        this.workflowRepository = workflowRepository;
        this.executionRepository = executionRepository;
        this.transactionManager = transactionManager;
    }

    @SuppressWarnings("unchecked")
    public void record(Workflow workflow, Integer version, Map<String, Object> inputData,
                       Map<String, Object> engineResult, Map<String, Object> context,
                       long durationMs, String source, String resumedFromNode) {
        try {
            var execution = new WorkflowExecution();
            execution.setExecutionId(UUID.randomUUID().toString());
            execution.setWorkflowId(workflow.getId());
            execution.setWorkflowName(workflow.getName());
            execution.setWorkflowVersion(version);
            execution.setStatus(String.valueOf(engineResult.getOrDefault("status",
                    Boolean.TRUE.equals(engineResult.get("success")) ? "completed" : "failed")));
            execution.setTriggeredBy(context != null ? String.valueOf(context.getOrDefault("username", "system")) : "system");
            execution.setSource(source);
            execution.setResumedFromNode(resumedFromNode);
            execution.setInputData(inputData);
            Object response = engineResult.get("response");
            if (response instanceof Map) {
                execution.setResponseData((Map<String, Object>) response);
            } else if (response != null) {
                execution.setResponseData(Map.of("value", response));
            }
            if (engineResult.get("executionPath") instanceof List) {
                execution.setExecutionPath((List<Map<String, Object>>) engineResult.get("executionPath"));
            }
            if (engineResult.get("error") != null) {
                execution.setErrorMessage(String.valueOf(engineResult.get("error")));
            }
            if (engineResult.get("pausedNodeId") != null) {
                execution.setPausedNodeId(String.valueOf(engineResult.get("pausedNodeId")));
            }
            execution.setStartedAt(LocalDateTime.now().minusNanos(durationMs * 1_000_000));
            execution.setDurationMs(durationMs);
            var template = new TransactionTemplate(transactionManager);
            template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            template.executeWithoutResult(status -> executionRepository.save(execution));
        } catch (Throwable e) {
            logger.warn("Execution history could not be recorded: {}", e.toString());
        }
    }

    public void recordResume(Long workflowId, Integer version, Map<String, Object> engineResult,
                             String source, String resumedFromNode, String triggeredBy) {
        workflowRepository.findById(workflowId).ifPresent(workflow ->
                record(workflow, version, null, engineResult,
                        new HashMap<>(Map.of("username", triggeredBy != null ? triggeredBy : "system")),
                        0L, source, resumedFromNode));
    }
}
