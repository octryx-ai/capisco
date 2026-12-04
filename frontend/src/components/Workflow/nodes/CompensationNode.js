import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Undo2 } from 'lucide-react';

/**
 * Registers a clean-up action that is guaranteed to run at the end of the
 * workflow - including after an error. The node itself holds nothing up: it
 * passes straight on, which is why it has only one exit.
 */
const CompensationNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};

  return (
    <div className="bg-node-control-50 text-node-control-900 border-2 border-node-control-500 rounded-md px-4 py-3 min-w-[190px]">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
      />

      <div className="flex items-center">
        <Undo2 size={16} className="mr-2 text-node-control-700" />
        <div className="font-semibold text-sm">
          {data.label || translate('componentProps.workflow.node.compensation.label', 'Cleanup')}
        </div>
      </div>

      <div className="mt-2 text-xs">
        <div className="text-node-control-800">
          {config.label || translate('componentProps.workflow.node.compensation.hint', 'Runs at the end - also after a failure')}
        </div>
        {config.nodeType && (
          <div className="mt-1">
            <span className="font-medium">{translate('componentProps.workflow.node.compensation.via', 'via')}:</span>{' '}
            <span className="bg-node-control-100 px-2 py-0.5 rounded">{config.nodeType}</span>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
      />
    </div>
  );
};

export default memo(CompensationNode);
