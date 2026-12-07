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

/** Collaborators of the engine; the optional and late-injected ones are set after construction. */
final class EngineServices {

    WorkflowExecutionService workflowExecutionService;
    ScriptExecutionService scriptExecutionService;
    ExpressionNodeService expressionNodeService;
    DecisionTableNodeService decisionTableNodeService;
    AggregatorNodeService aggregatorNodeService;
    FunctionNodeService functionNodeService;
    JoinNodeService joinNodeService;
    ValidationNodeService validationNodeService;
    TransformNodeService transformNodeService;
    KeyValueNodeService keyValueNodeService;
    DataQueryNodeService dataQueryNodeService;
    AuditTrailService auditTrailService;
    RoleAuthorizationService roleAuthorizationService;
    HttpServiceClient httpServiceClient;
    EventNodeService eventNodeService;
    QueueNodeService queueNodeService;
    ApprovalService approvalService;
    WorkflowJobQueueService jobQueueService;
    WorkflowRepository workflowRepository;
    WorkflowVersionRepository versionRepository;
    ObjectMapper objectMapper;

    DeadlineNodeService deadlineNodeService;
    WorkflowEventWaitService eventWaitService;
    ConnectorNodeService connectorNodeService;
    TenantPropertyNodeService tenantPropertyNodeService;
    ai.octryx.capisco.workflow.service.ListEntryNodeService listEntryNodeService;
    WorkflowIdempotencyService idempotencyService;
    UpsertNodeService upsertNodeService;
    ai.octryx.capisco.workflow.extension.ExtensionNodeRunner extensionNodes;
}
