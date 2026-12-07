import React from 'react';
import { Trash2, X } from 'lucide-react';
import { getValidationMessageFor } from './nodeValidation';
import DataQueryNodePanel from './inspector/DataQueryNodePanel';
import KeyValueNodePanel from './inspector/KeyValueNodePanel';
import ExpressionNodePanel from './inspector/ExpressionNodePanel';
import DataTransformNodePanel from './inspector/DataTransformNodePanel';
import AggregatorNodePanel from './inspector/AggregatorNodePanel';
import FunctionNodePanel from './inspector/FunctionNodePanel';
import JoinNodePanel from './inspector/JoinNodePanel';
import ValidationNodePanel from './inspector/ValidationNodePanel';
import DecisionTableNodePanel from './inspector/DecisionTableNodePanel';
import StartNodePanel from './inspector/StartNodePanel';
import ConditionalNodePanel from './inspector/ConditionalNodePanel';
import ScriptNodePanel from './inspector/ScriptNodePanel';
import AuditNodePanel from './inspector/AuditNodePanel';
import WaitForEventNodePanel from './inspector/WaitForEventNodePanel';
import ParallelNodePanel from './inspector/ParallelNodePanel';
import DeadlineNodePanel from './inspector/DeadlineNodePanel';
import HttpRequestNodePanel from './inspector/HttpRequestNodePanel';
import AuthorizationNodePanel from './inspector/AuthorizationNodePanel';
import ResponseNodePanel from './inspector/ResponseNodePanel';
import ApprovalNodePanel from './inspector/ApprovalNodePanel';
import SubflowNodePanel from './inspector/SubflowNodePanel';
import TimerNodePanel from './inspector/TimerNodePanel';
import CompensationNodePanel from './inspector/CompensationNodePanel';
import IdempotencyNodePanel from './inspector/IdempotencyNodePanel';
import LockNodePanel from './inspector/LockNodePanel';
import MappingNodePanel from './inspector/MappingNodePanel';
import UpsertNodePanel from './inspector/UpsertNodePanel';
import BatchNodePanel from './inspector/BatchNodePanel';
import QueueNodePanel from './inspector/QueueNodePanel';
import ConnectorNodePanel from './inspector/ConnectorNodePanel';
import TenantPropertyNodePanel from './inspector/TenantPropertyNodePanel';
import ExtensionNodePanel from './inspector/ExtensionNodePanel';
import ListEntryNodePanel from './inspector/ListEntryNodePanel';
import EventNodePanel from './inspector/EventNodePanel';
import LoopNodePanel from './inspector/LoopNodePanel';
import ErrorHandlerNodePanel from './inspector/ErrorHandlerNodePanel';

const nodePanels = {
  dataQueryNode: DataQueryNodePanel,
  keyValueNode: KeyValueNodePanel,
  expressionNode: ExpressionNodePanel,
  dataTransformNode: DataTransformNodePanel,
  aggregatorNode: AggregatorNodePanel,
  functionNode: FunctionNodePanel,
  joinNode: JoinNodePanel,
  validationNode: ValidationNodePanel,
  decisionTableNode: DecisionTableNodePanel,
  startNode: StartNodePanel,
  conditionalNode: ConditionalNodePanel,
  scriptNode: ScriptNodePanel,
  auditNode: AuditNodePanel,
  waitForEventNode: WaitForEventNodePanel,
  parallelNode: ParallelNodePanel,
  deadlineNode: DeadlineNodePanel,
  httpRequestNode: HttpRequestNodePanel,
  authorizationNode: AuthorizationNodePanel,
  responseNode: ResponseNodePanel,
  approvalNode: ApprovalNodePanel,
  subflowNode: SubflowNodePanel,
  timerNode: TimerNodePanel,
  compensationNode: CompensationNodePanel,
  idempotencyNode: IdempotencyNodePanel,
  lockNode: LockNodePanel,
  mappingNode: MappingNodePanel,
  upsertNode: UpsertNodePanel,
  batchNode: BatchNodePanel,
  queueNode: QueueNodePanel,
  connectorNode: ConnectorNodePanel,
  tenantPropertyNode: TenantPropertyNodePanel,
  extensionNode: ExtensionNodePanel,
  listEntryNode: ListEntryNodePanel,
  eventNode: EventNodePanel,
  loopNode: LoopNodePanel,
  errorHandlerNode: ErrorHandlerNodePanel,
};

/**
 * The name later steps use for a node's result: its label with every character other than letters, digits and _
 * replaced by _, as the engine stores it (RunState.recordResult); the node id when there is no label.
 */
export const resultName = node => {
  const label = String(node?.data?.label || '').trim();
  return label ? label.replace(/[^a-zA-Z0-9_]/g, '_') : node?.id;
};

/** Right sidebar with the properties of the selected node. */
export default function NodeInspector({ ctx }) {
  const { selectedNode, setSelectedNode, handleNodeChange, handleNodeDelete, translate } = ctx;
  const Panel = Object.hasOwn(nodePanels, selectedNode.type) ? nodePanels[selectedNode.type] : null;
  return (
    <aside className="wf-inspector">
      <div className="wf-inspector__head">
        <div className="wf-inspector__head-title">
          <h3>
            {translate('componentProps.workflow.editor.nodeProperties', 'Node Properties')}
          </h3>
          <span className="wf-inspector__type-chip" title={selectedNode.type}>
            {String(selectedNode.type || '').replace(/Node$/, '')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSelectedNode(null)}
          className="wf-btn wf-btn--icon"
          aria-label={translate('common.close', 'Close')}
        >
          <X size={14} />
        </button>
      </div>

      <div className="wf-inspector__body">
      <div className="space-y-3">
        {/* Validation banner */}
        {(() => {
          const msg = getValidationMessageFor(selectedNode, translate);
          return msg ? (
            <div className="wf-inspector__status wf-inspector__status--error">
              {msg}
            </div>
          ) : (
            <div className="wf-inspector__status wf-inspector__status--ok">
              {translate('configured', 'Configured')}
            </div>
          );
        })()}
        {/* Common properties for all node types */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {translate('componentProps.workflow.editor.nodeLabel', 'Label')}
          </label>
          <input
            type="text"
            value={selectedNode.data.label || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { label: e.target.value })}
            className="input w-full"
          />
          {selectedNode.type !== 'startNode' && (
            <div className="text-xs text-gray-500 mt-1" data-testid="node-result-name">
              {translate('componentProps.workflow.editor.resultName', 'Later steps read its result as')}{' '}
              <code>{resultName(selectedNode)}</code>
            </div>
          )}
        </div>

        {/* Node type specific properties */}
        {Panel && <Panel ctx={ctx} />}

        {/* Delete node button */}
        <div className="pt-3 border-t" style={{ borderColor: 'var(--apb-border)' }}>
          <button
            type="button"
            onClick={() => handleNodeDelete(selectedNode.id)}
            className="wf-btn wf-btn--danger w-full"
          >
            <Trash2 size={13} />
            {translate('componentProps.workflow.editor.deleteNode', 'Delete Node')}
          </button>
        </div>
      </div>
      </div>
    </aside>
  );
}
