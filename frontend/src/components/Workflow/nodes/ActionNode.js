import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { CornerDownRight, X, Zap } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const ActionNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const reactFlowInstance = useReactFlow();
  
  const handleDelete = (event) => {
    event.stopPropagation();
    
    if (reactFlowInstance) {
      // Remove the node from the flow
      reactFlowInstance.deleteElements({ nodes: [{ id }] });
      
      // If data has an onDelete callback, call it
      if (data.onDelete) {
        data.onDelete(id);
      }
    }
  };
  
  // Define different action types
  const actionTypes = {
    api: translate('componentProps.workflow.node.action.type.api', 'API Call'),
    notification: translate('componentProps.workflow.node.action.type.notification', 'Send Notification'),
    database: translate('componentProps.workflow.node.action.type.database', 'Database Operation'),
    custom: translate('componentProps.workflow.node.action.type.custom', 'Custom Action')
  };
  
  return (
    <div 
      className="bg-node-io-50 text-node-io-800 border-2 border-node-io-300 rounded-md px-4 py-3 min-w-[180px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center font-semibold text-sm">
          <CornerDownRight size={16} className="mr-2 text-node-io-600" />
          {data.label || translate('componentProps.workflow.node.action.label', 'Action')}
        </div>
        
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
      </div>
      
      <div className="mt-1 text-xs">
        <div>
          <span className="font-medium">{translate('componentProps.workflow.node.action.name', 'Action')}:</span>
          <code className="ml-1 bg-node-io-100 px-1 py-0.5 rounded">{data.action || 'doAction'}</code>
        </div>
        
        {data.inputs && data.inputs.length > 0 && (
          <div className="mt-1">
            <span className="font-medium">{translate('componentProps.workflow.node.action.inputs', 'Inputs')}:</span>
            <div className="ml-1 mt-1 space-x-1">
              {data.inputs.map((input, index) => (
                <span key={index} className="inline-block bg-node-io-100 px-1 py-0.5 rounded text-xs">
                  {input}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {/* Action type badge */}
      {data.actionType && (
        <div className="text-xs mt-1 bg-node-io-50 py-1 px-2 rounded">
          {actionTypes[data.actionType] || data.actionType}
        </div>
      )}
      
      {/* Input and output handles */}
      <Handle
        type="target"
        position={Position.Top}
        id="input"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-io-600 border-2 border-node-io-700"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-io-600 border-2 border-node-io-700"
      />
    </div>
  );
};

export default memo(ActionNode);
