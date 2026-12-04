import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { Send, X } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

/**
 * Queue node: writes a message to Kafka or ActiveMQ - the way to communicate
 * indirectly with other systems from a workflow.
 */
const QueueNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const reactFlowInstance = useReactFlow();

  const config = data.configuration || {};
  const brokerType = config.brokerType || 'kafka';
  const destination = config.destination || '';

  const handleDelete = (event) => {
    event.stopPropagation();
    if (reactFlowInstance) {
      reactFlowInstance.deleteElements({ nodes: [{ id }] });
      if (data.onDelete) data.onDelete(id);
    }
  };

  return (
    <div
      className="bg-node-io-50 text-node-io-900 border-2 border-node-io-400 rounded-md px-4 py-3 min-w-[190px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <Handle type="target" position={Position.Top} id="input"
        isConnectable={isConnectable} className="w-3 h-3 bg-node-io-600 border-2 border-node-io-700" />

      <div className="flex items-center justify-between">
        <div className="flex items-center font-semibold text-sm">
          <Send size={15} className="mr-2 text-node-io-600" />
          {data.label || translate('componentProps.workflow.node.queue.label', 'Queue')}
        </div>
        {showDeleteButton && (
          <button onClick={handleDelete}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}>
            <X size={14} />
          </button>
        )}
      </div>

      <div className="mt-1 text-xs space-y-1">
        <div>
          <span className="font-medium">{translate('componentProps.workflow.node.queue.broker', 'Broker')}:</span>
          <span className="ml-1 bg-node-io-100 px-1.5 py-0.5 rounded uppercase">{brokerType}</span>
        </div>
        <div className="truncate">
          <span className="font-medium">{translate('componentProps.workflow.node.queue.destination', 'Destination')}:</span>
          <code className="ml-1 bg-node-io-100 px-1 py-0.5 rounded">
            {destination || translate('componentProps.workflow.node.queue.notSet', 'not set')}
          </code>
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} id="output"
        isConnectable={isConnectable} className="w-3 h-3 bg-node-io-600 border-2 border-node-io-700" />
    </div>
  );
};

export default memo(QueueNode);
