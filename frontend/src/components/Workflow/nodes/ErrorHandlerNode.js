import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { AlertTriangle } from 'lucide-react';

const ErrorHandlerNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  
  return (
    <div className="bg-node-control-100 text-node-control-800 border-2 border-node-control-500 rounded-md px-4 py-3 min-w-[180px]">
      {/* Input handle */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
      />
      
      <div className="flex items-center">
        <AlertTriangle size={16} className="mr-2 text-node-control-700" />
        <div className="font-semibold text-sm">
          {data.label || translate('componentProps.workflow.node.errorHandler.label', 'Error Handler')}
        </div>
      </div>
      
      {/* Error details */}
      <div className="mt-2 text-xs">
        {data.errorTypes && (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.errorHandler.types', 'Error Types')}:</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {data.errorTypes.map((type, index) => (
                <span key={index} className="bg-node-control-50 px-2 py-0.5 rounded text-xs">
                  {type}
                </span>
              ))}
            </div>
          </div>
        )}
        
        {data.retryConfig && (
          <div className="mt-2">
            <span className="font-medium">{translate('componentProps.workflow.node.errorHandler.retry', 'Retry')}:</span>
            <span className="ml-1">
              {translate('componentProps.workflow.node.errorHandler.retryCount', '{count} times').replace('{count}', data.retryConfig.count)}
            </span>
            {data.retryConfig.delay && (
              <span className="ml-1">
                ({translate('componentProps.workflow.node.errorHandler.retryDelay', 'delay: {delay}').replace('{delay}', data.retryConfig.delay)})
              </span>
            )}
          </div>
        )}
      </div>
      
      {/* Success output handle (when error is handled) */}
      <div className="absolute -right-10 top-1/3 transform translate-x-full">
        <div className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 text-xs px-2 py-1 rounded-md mb-1">
          {translate('componentProps.workflow.node.errorHandler.handled', 'Handled')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="handled"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-green-600 border-2 border-green-700"
        />
      </div>
      
      {/* Failure output handle (when error can't be handled) */}
      <div className="absolute -right-10 bottom-1/3 transform translate-x-full">
        <div className="bg-node-control-100 text-node-control-800 dark:bg-node-control-900/30 dark:text-node-control-300 text-xs px-2 py-1 rounded-md mb-1">
          {translate('componentProps.workflow.node.errorHandler.unhandled', 'Unhandled')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="unhandled"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
        />
      </div>
    </div>
  );
};

export default memo(ErrorHandlerNode);
