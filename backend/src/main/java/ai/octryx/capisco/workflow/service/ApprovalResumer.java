package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.function.Supplier;

/** Continues a paused workflow after an approval decision along the matching output handle. */
final class ApprovalResumer {

    private static final Logger logger = LoggerFactory.getLogger(ApprovalResumer.class);

    private final WorkflowVersionRepository versionRepository;
    private final ObjectMapper objectMapper;
    private final WorkflowGraphEngine graphEngine;
    private final Supplier<WorkflowService> history;
    private final ApprovalRunIdentity identity;

    ApprovalResumer(WorkflowVersionRepository versionRepository, ObjectMapper objectMapper,
                    WorkflowGraphEngine graphEngine, Supplier<WorkflowService> history, ApprovalRunIdentity identity) {
        this.versionRepository = versionRepository;
        this.objectMapper = objectMapper;
        this.graphEngine = graphEngine;
        this.history = history;
        this.identity = identity;
    }

    /**
     * Runs asynchronously so the approve/reject call is not blocked; handle is approved, rejected or expired.
     * The run continues as its initiator, so connector rights and audit entries refer to that person.
     */
    CompletableFuture<Void> resumeAsync(WorkflowApproval approval, String handle) {
        return CompletableFuture.runAsync(() -> identity.runAs(approval, handle, () -> {
            try {
                resume(approval, handle);
            } catch (Exception e) {
                logger.error("Failed to resume workflow after approval {} ({}): {}",
                        approval.getApprovalId(), handle, e.getMessage(), e);
            }
        }));
    }

    private void resume(WorkflowApproval approval, String handle) throws Exception {
        var versionOpt = versionRepository.findByWorkflowIdAndVersion(
                approval.getWorkflowId(), approval.getWorkflowVersion());
        if (versionOpt.isEmpty()) {
            logger.error("Cannot resume workflow {}: version {} not found",
                    approval.getWorkflowId(), approval.getWorkflowVersion());
            return;
        }
        var version = versionOpt.get();
        List<Map<String, Object>> nodes = parseGraphData(version.getNodesData());
        List<Map<String, Object>> edges = parseGraphData(version.getEdgesData());

        Map<String, Object> contextData = new HashMap<>();
        if (approval.getContextData() != null && !approval.getContextData().isBlank()) {
            contextData = objectMapper.readValue(approval.getContextData(), new TypeReference<Map<String, Object>>() {});
        }
        Map<String, Object> approvalResult = new HashMap<>();
        approvalResult.put("approvalId", approval.getApprovalId());
        approvalResult.put("approvalStatus", handle);
        approvalResult.put("approved", "approved".equals(handle));
        approvalResult.put("completedBy", approval.getApprovedBy());
        approvalResult.put("comment", approval.getApprovalComment());
        if (contextData.get("vars") instanceof Map) {
            @SuppressWarnings("unchecked")
            Map<String, Object> vars = (Map<String, Object>) contextData.get("vars");
            vars.put("approval", approvalResult);
            vars.put(approval.getNodeId(), approvalResult);
            vars.put("approvalStatus", handle);
        } else {
            contextData.put("approval", approvalResult);
            contextData.put("approvalStatus", handle);
        }

        Map<String, Object> result = graphEngine.resumeFromSuspension(
                nodes, edges, approval.getNodeId(), handle, contextData);
        logger.info("Workflow {} resumed after approval {} ({}): status={}",
                approval.getWorkflowId(), approval.getApprovalId(), handle, result.get("status"));
        history.get().recordResumeExecution(approval.getWorkflowId(),
                approval.getWorkflowVersion(), result, "resume-approval",
                approval.getNodeId(), approval.getApprovedBy());
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseGraphData(Object raw) throws Exception {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (raw instanceof List) {
            return (List<Map<String, Object>>) raw;
        }
        String json = raw instanceof String ? (String) raw : objectMapper.writeValueAsString(raw);
        return objectMapper.readValue(json, new TypeReference<List<Map<String, Object>>>() {});
    }
}
