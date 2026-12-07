package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.script.service.ScriptExecutionService;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import ai.octryx.capisco.workflow.service.AggregatorNodeService;
import ai.octryx.capisco.workflow.service.ApprovalService;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import ai.octryx.capisco.workflow.service.DataQueryNodeService;
import ai.octryx.capisco.workflow.service.DeadlineNodeService;
import ai.octryx.capisco.workflow.service.DecisionTableNodeService;
import ai.octryx.capisco.workflow.service.EventNodeService;
import ai.octryx.capisco.workflow.service.ExpressionNodeService;
import ai.octryx.capisco.workflow.service.FunctionNodeService;
import ai.octryx.capisco.workflow.service.HttpServiceClient;
import ai.octryx.capisco.workflow.service.JoinNodeService;
import ai.octryx.capisco.workflow.service.KeyValueNodeService;
import ai.octryx.capisco.workflow.service.QueueNodeService;
import ai.octryx.capisco.workflow.service.RoleAuthorizationService;
import ai.octryx.capisco.workflow.service.TenantPropertyNodeService;
import ai.octryx.capisco.workflow.service.TransformNodeService;
import ai.octryx.capisco.workflow.service.UpsertNodeService;
import ai.octryx.capisco.workflow.service.ValidationNodeService;
import ai.octryx.capisco.workflow.service.WorkflowEventWaitService;
import ai.octryx.capisco.workflow.service.WorkflowExecutionService;
import ai.octryx.capisco.workflow.service.WorkflowIdempotencyService;
import ai.octryx.capisco.workflow.service.WorkflowJobQueueService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * Executes the reactflow graph (nodes + edges) of a workflow version.
 * Routes along edge handles, runs loops and subflows, and suspends at approvals, timers and event waits.
 */
@Service
public class WorkflowGraphEngine {

    private final EngineServices services = new EngineServices();
    private final GraphRunner runner;

    public WorkflowGraphEngine(WorkflowExecutionService workflowExecutionService,
                               ScriptExecutionService scriptExecutionService,
                               ExpressionNodeService expressionNodeService,
                               DecisionTableNodeService decisionTableNodeService,
                               AggregatorNodeService aggregatorNodeService,
                               FunctionNodeService functionNodeService,
                               JoinNodeService joinNodeService,
                               ValidationNodeService validationNodeService,
                               TransformNodeService transformNodeService,
                               KeyValueNodeService keyValueNodeService,
                               DataQueryNodeService dataQueryNodeService,
                               AuditTrailService auditTrailService,
                               RoleAuthorizationService roleAuthorizationService,
                               HttpServiceClient httpServiceClient,
                               EventNodeService eventNodeService,
                               QueueNodeService queueNodeService,
                               @Lazy ApprovalService approvalService,
                               @Lazy WorkflowJobQueueService jobQueueService,
                               WorkflowRepository workflowRepository,
                               WorkflowVersionRepository versionRepository,
                               ObjectMapper objectMapper) {
        services.workflowExecutionService = workflowExecutionService;
        services.scriptExecutionService = scriptExecutionService;
        services.expressionNodeService = expressionNodeService;
        services.decisionTableNodeService = decisionTableNodeService;
        services.aggregatorNodeService = aggregatorNodeService;
        services.functionNodeService = functionNodeService;
        services.joinNodeService = joinNodeService;
        services.validationNodeService = validationNodeService;
        services.transformNodeService = transformNodeService;
        services.keyValueNodeService = keyValueNodeService;
        services.dataQueryNodeService = dataQueryNodeService;
        services.auditTrailService = auditTrailService;
        services.roleAuthorizationService = roleAuthorizationService;
        services.httpServiceClient = httpServiceClient;
        services.eventNodeService = eventNodeService;
        services.queueNodeService = queueNodeService;
        services.approvalService = approvalService;
        services.jobQueueService = jobQueueService;
        services.workflowRepository = workflowRepository;
        services.versionRepository = versionRepository;
        services.objectMapper = objectMapper;
        this.runner = new GraphRunner(services);
    }

    @Autowired
    public void setDeadlineNodeService(DeadlineNodeService service) {
        services.deadlineNodeService = service;
    }

    @Autowired
    public void setEventWaitService(@Lazy WorkflowEventWaitService service) {
        services.eventWaitService = service;
    }

    @Autowired
    public void setConnectorNodeService(ConnectorNodeService service) {
        services.connectorNodeService = service;
    }

    @Autowired(required = false)
    public void setTenantPropertyNodeService(TenantPropertyNodeService service) {
        services.tenantPropertyNodeService = service;
    }

    @Autowired(required = false)
    public void setListEntryNodeService(ai.octryx.capisco.workflow.service.ListEntryNodeService service) {
        services.listEntryNodeService = service;
    }

    @Autowired(required = false)
    public void setIdempotencyService(WorkflowIdempotencyService service) {
        services.idempotencyService = service;
    }

    @Autowired(required = false)
    public void setUpsertNodeService(UpsertNodeService service) {
        services.upsertNodeService = service;
    }

    /** Node types registered by the core and by modules (graph type {@code extensionNode}). */
    @Autowired(required = false)
    public void setExtensionNodes(@Lazy ai.octryx.capisco.workflow.extension.ExtensionNodeRunner runner) {
        services.extensionNodes = runner;
    }

    /**
     * Runs the graph from its start node.
     *
     * @return success, status (completed|paused|failed), output, executionPath, response, summary
     */
    public Map<String, Object> execute(List<Map<String, Object>> nodes,
                                       List<Map<String, Object>> edges,
                                       Map<String, Object> input,
                                       Map<String, Object> context) {
        return runner.execute(nodes, edges, input, context);
    }

    /** Continues a paused run at the given node handle with the stored suspension context. */
    public Map<String, Object> resumeFromSuspension(List<Map<String, Object>> nodes,
                                                    List<Map<String, Object>> edges,
                                                    String nodeId,
                                                    String handle,
                                                    Map<String, Object> contextData) {
        return runner.resumeFromSuspension(nodes, edges, nodeId, handle, contextData);
    }

    /** Rebuilds [input, context, vars] from a stored suspension context. */
    public static Map<String, Object>[] restoreSuspensionContext(Map<String, Object> contextData) {
        return EngineJson.restoreSuspensionContext(contextData);
    }

    /** Evaluates a condition (JavaScript or {@code ${path}} placeholders) against the variables. */
    public boolean evaluateCondition(String condition, Map<String, Object> vars) {
        return runner.conditions.evaluate(condition, vars);
    }
}
