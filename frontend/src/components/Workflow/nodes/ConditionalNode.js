import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { GitMerge, X, Plus } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const ConditionalNode = ({ data, isConnectable, id }) => {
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

  // Get branches from configuration
  const branches = data.configuration?.branches || [];
  const hasElse = data.configuration?.hasElse || false;

  return (
    <div
      className="bg-node-flow-50 dark:bg-node-flow-900/30 text-node-flow-800 dark:text-node-flow-200 border-2 border-node-flow-300 dark:border-node-flow-600
        rounded-md px-4 py-3 min-w-[250px] relative"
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
        id="input"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
      />

      <div className="flex items-center mb-2">
        <GitMerge size={16} className="mr-2 text-node-flow-600 dark:text-node-flow-400" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.conditional.label', 'Multi-Branch')}</div>
      </div>

      {/* Branches summary */}
      <div className="text-xs">
        {branches.length > 0 || hasElse ? (
          <div>
            <div className="font-medium mb-2">
              {branches.length} condition{branches.length !== 1 ? 's' : ''} configured
              {hasElse && ' + ELSE'}
            </div>
            <div className="space-y-1" id={`branches-container-${id}`}>
              {branches.map((branch, index) => (
                <div key={index} className="flex items-center text-xs bg-node-flow-100 dark:bg-node-flow-800/50 px-2 py-1 rounded min-h-[24px]">
                  <span className="flex-1 font-mono text-node-flow-700 dark:text-node-flow-300">
                    {branch.condition.length > 25 ? `${branch.condition.substring(0, 25)}...` : branch.condition}
                  </span>
                </div>
              ))}
              {hasElse && (
                <div className="flex items-center text-xs bg-gray-100 dark:bg-gray-800/50 px-2 py-1 rounded min-h-[24px]">
                  <span className="flex-1 font-mono text-gray-700 dark:text-gray-300">ELSE</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center text-amber-700 dark:text-amber-300">
            <span>No conditions configured</span>
          </div>
        )}
      </div>

      {/* Output handles aligned with branch rows - using pixel positioning like BranchNode */}
      {branches.map((branch, index) => {
        // Calculate exact pixel position based on branch row - similar to your BranchNode
        const headerHeight = 70; // Header section height
        const rowHeight = 26; // Each branch row height including gap
        const handleTop = headerHeight + index * rowHeight + rowHeight / 2; // Center of each row

        return (
          <Handle
            key={`branch-${index}`}
            type="source"
            position={Position.Right}
            id={`branch-${index}`}
            isConnectable={isConnectable}
            className="w-3 h-3 bg-blue-600 border-2 border-blue-700"
            style={{ top: `${handleTop}px` }}
          />
        );
      })}

      {/* ELSE handle if configured */}
      {hasElse &&
        (() => {
          const headerHeight = 70;
          const rowHeight = 26;
          const elseRowIndex = branches.length; // ELSE comes after all condition branches
          const elseHandleTop = headerHeight + elseRowIndex * rowHeight + rowHeight / 2;

          return (
            <Handle
              key="else"
              type="source"
              position={Position.Right}
              id="else"
              isConnectable={isConnectable}
              className="w-3 h-3 bg-gray-600 border-2 border-gray-700"
              style={{ top: `${elseHandleTop}px` }}
            />
          );
        })()}
    </div>
  );
};

export default memo(ConditionalNode);
