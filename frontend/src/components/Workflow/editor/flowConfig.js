import { MarkerType } from 'reactflow';
import StartNode from '../nodes/StartNode';
import ConditionalNode from '../nodes/ConditionalNode';
import ScriptNode from '../nodes/ScriptNode';
import ApprovalNode from '../nodes/ApprovalNode';
import HttpRequestNode from '../nodes/HttpRequestNode';
import SubflowNode from '../nodes/SubflowNode';
import TimerNode from '../nodes/TimerNode';
import EventNode from '../nodes/EventNode';
import LoopNode from '../nodes/LoopNode';
import AuthorizationNode from '../nodes/AuthorizationNode';
import ResponseNode from '../nodes/ResponseNode';
import DataQueryNode from '../nodes/DataQueryNode';
import KeyValueNode from '../nodes/KeyValueNode';
import ExpressionNode from '../nodes/ExpressionNode';
import AggregatorNode from '../nodes/AggregatorNode';
import FunctionNode from '../nodes/FunctionNode';
import JoinNode from '../nodes/JoinNode';
import ValidationNode from '../nodes/ValidationNode';
import DecisionTableNode from '../nodes/DecisionTableNode';
import ActionNode from '../nodes/ActionNode';
import SettingsNode from '../nodes/SettingsNode';
import DataTransformNode from '../nodes/DataTransformNode';
import ErrorHandlerNode from '../nodes/ErrorHandlerNode';
import CompensationNode from '../nodes/CompensationNode';
import IdempotencyNode from '../nodes/IdempotencyNode';
import LockNode from '../nodes/LockNode';
import BatchNode from '../nodes/BatchNode';
import UpsertNode from '../nodes/UpsertNode';
import MappingNode from '../nodes/MappingNode';
import QueueNode from '../nodes/QueueNode';
import ConnectorNode from '../nodes/ConnectorNode';
import TenantPropertyNode from '../nodes/TenantPropertyNode';
import ExtensionNode from '../nodes/ExtensionNode';
import ListEntryNode from '../nodes/ListEntryNode';
import CustomDeleteEdge from './CustomDeleteEdge';

/** Node type mapping for ReactFlow. */
export const nodeTypes = {
  startNode: StartNode,
  conditionalNode: ConditionalNode,
  scriptNode: ScriptNode,
  approvalNode: ApprovalNode,
  httpRequestNode: HttpRequestNode,
  // These nodes render their setting (what is waited for, what is assigned), so no click is needed to see it.
  auditNode: SettingsNode,
  waitForEventNode: SettingsNode,
  parallelNode: SettingsNode,
  deadlineNode: SettingsNode,
  subflowNode: SubflowNode,
  timerNode: TimerNode,
  eventNode: EventNode,
  loopNode: LoopNode,
  authorizationNode: AuthorizationNode,
  responseNode: ResponseNode,
  dataQueryNode: DataQueryNode,
  keyValueNode: KeyValueNode,
  expressionNode: ExpressionNode,
  aggregatorNode: AggregatorNode,
  functionNode: FunctionNode,
  joinNode: JoinNode,
  validationNode: ValidationNode,
  decisionTableNode: DecisionTableNode,
  actionNode: ActionNode,
  dataTransformNode: DataTransformNode,
  errorHandlerNode: ErrorHandlerNode,
  compensationNode: CompensationNode,
  idempotencyNode: IdempotencyNode,
  lockNode: LockNode,
  batchNode: BatchNode,
  upsertNode: UpsertNode,
  mappingNode: MappingNode,
  queueNode: QueueNode,
  connectorNode: ConnectorNode,
  tenantPropertyNode: TenantPropertyNode,
  extensionNode: ExtensionNode,
  listEntryNode: ListEntryNode
};

export const edgeTypes = { customDeleteEdge: CustomDeleteEdge };

/** Edge styling: crisp vector connections. */
export const defaultEdgeOptions = {
  animated: false,
  type: 'customDeleteEdge',
  style: {
    strokeWidth: 1.75,
  },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    width: 14,
    height: 14,
    color: 'var(--wf-edge)',
  },
  deletable: true,
};

/** Highlights the selected edge. */
export const getEdgeStyle = (edge, selectedEdge) => ({
  ...defaultEdgeOptions.style,
  strokeWidth: selectedEdge?.id === edge.id ? 4 : 2,
  stroke: selectedEdge?.id === edge.id ? '#ef4444' : '#6b7280',
});
