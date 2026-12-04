import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Layers, X, Play, AlertCircle } from 'lucide-react';

const SubflowNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const reactFlowInstance = useReactFlow();

  const handleDelete = event => {
    event.stopPropagation();

    if (reactFlowInstance) {
      reactFlowInstance.deleteElements({ nodes: [{ id }] });

      if (data.onDelete) {
        data.onDelete(id);
      }
    }
  };

  return (
    <div
      className="bg-node-flow-100 dark:bg-node-flow-900/30 text-node-flow-800 dark:text-node-flow-200 border-2 border-node-flow-500 dark:border-node-flow-600
        rounded-md px-4 py-3 min-w-[200px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      {/* Delete button */}
      {showDeleteButton && (
        <button
          onClick={handleDelete}
          className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors"
          title={translate('componentProps.workflow.node.delete', 'Delete node')}
        >
          <X size={14} />
        </button>
      )}

      {/* Input handle */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
      />

      <div className="flex items-center mb-2">
        <Layers size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.subflow.label', 'Subflow')}</div>
      </div>

      {/* Workflow details */}
      <div className="text-xs space-y-1">
        {data.configuration?.selectedWorkflow ? (
          <div className="flex items-start">
            <Play size={12} className="mr-1 mt-0.5 text-green-600 dark:text-green-400 flex-shrink-0" />
            <div>
              <div className="font-medium text-node-flow-700 dark:text-node-flow-300">{data.configuration.selectedWorkflow.name}</div>
              <div className="text-xs text-node-flow-600 dark:text-node-flow-400 mt-1">
                ID: {data.configuration.selectedWorkflow.id}
                {data.configuration.selectedWorkflow.version && <span className="ml-2">v{data.configuration.selectedWorkflow.version}</span>}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center text-amber-700 dark:text-amber-300">
            <AlertCircle size={12} className="mr-1 flex-shrink-0" />
            <span>No workflow selected</span>
          </div>
        )}

        {/* Input mapping info */}
        {data.configuration?.inputMapping && Object.keys(data.configuration.inputMapping).length > 0 && (
          <div className="text-xs text-node-flow-600 dark:text-node-flow-400 bg-node-flow-50 dark:bg-node-flow-800/50 px-1 py-0.5 rounded">
            {Object.keys(data.configuration.inputMapping).length} input mapping{Object.keys(data.configuration.inputMapping).length !== 1 ? 's' : ''} configured
          </div>
        )}
      </div>

      {/* Success output handle with label */}
      <div className="absolute -right-2 top-[30%] transform -translate-y-1/2">
        <Handle type="source" position={Position.Right} id="success" isConnectable={isConnectable} className="w-3 h-3 bg-green-600 border-2 border-green-700" />
        <div
          className="absolute -right-16 top-1/2 transform -translate-y-1/2 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 text-xs px-2
          py-0.5 rounded whitespace-nowrap"
        >
          Success
        </div>
      </div>

      {/* Error output handle with label */}
      <div className="absolute -right-2 top-[70%] transform -translate-y-1/2">
        <Handle type="source" position={Position.Right} id="error" isConnectable={isConnectable} className="w-3 h-3 bg-red-600 border-2 border-red-700" />
        <div
          className="absolute -right-14 top-1/2 transform -translate-y-1/2 bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-xs px-2 py-0.5
          rounded whitespace-nowrap"
        >
          Error
        </div>
      </div>
    </div>
  );
};

export default memo(SubflowNode);
