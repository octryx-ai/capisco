import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { X, Globe, Lock, Shield } from 'lucide-react';

const StartNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const reactFlowInstance = useReactFlow();

  const handleDelete = event => {
    event.stopPropagation();

    if (reactFlowInstance) {
      // Remove the node from the flow
      reactFlowInstance.deleteElements({ nodes: [{ id }] });

      // If data has an onDelete callback, call it (for consistent state management)
      if (data.onDelete) {
        data.onDelete(id);
      }
    }
  };

  // Access type indicators and formatting
  const accessTypeInfo = () => {
    // Default to public if isPublic is undefined
    const isPublic = data.isPublic !== undefined ? data.isPublic : true;

    return {
      icon: isPublic ? (
        <Globe size={12} className="mr-1 text-node-flow-600 dark:text-node-flow-400" />
      ) : (
        <Lock size={12} className="mr-1 text-node-flow-600 dark:text-node-flow-400" />
      ),
      label: isPublic
        ? translate('componentProps.workflow.node.start.accessType.public', 'Public')
        : translate('componentProps.workflow.node.start.accessType.internal', 'Internal'),
      bgColor: isPublic ? 'bg-node-flow-100 dark:bg-node-flow-800/50' : 'bg-node-flow-100 dark:bg-node-flow-800/50',
      textColor: isPublic ? 'text-node-flow-800 dark:text-node-flow-300' : 'text-node-flow-800 dark:text-node-flow-300'
    };
  };

  // Format allowed roles for display
  const formatAllowedRoles = () => {
    const roles = data.allowedRoles || [];

    if (roles.length === 0) {
      return translate('componentProps.workflow.node.start.roles.all', 'All roles');
    }

    if (roles.length <= 2) {
      return roles.join(', ');
    }

    return `${roles[0]}, ${roles[1]}, +${roles.length - 2}`;
  };

  const accessInfo = accessTypeInfo();

  return (
    <div
      className="bg-node-flow-100 dark:bg-node-flow-900/30 text-node-flow-800 dark:text-node-flow-200 border-2 border-node-flow-500 dark:border-node-flow-600
        rounded-md px-4 py-3 min-w-[180px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.start.label', 'Start')}</div>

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

      <div className="text-xs mt-1">
        <div className="mb-1">
          <span className="font-medium">{translate('componentProps.workflow.node.start.entryPoint', 'Entry Point')}:</span>
          <code className="ml-1 bg-node-flow-50 dark:bg-node-flow-800/50 dark:text-node-flow-300 px-1 py-0.5 rounded">{data.entryPoint || 'startEvent'}</code>
        </div>

        {/* Access type badge */}
        <div className="flex items-center mt-2">
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${accessInfo.bgColor} ${accessInfo.textColor}`}>
            {accessInfo.icon}
            {accessInfo.label}
          </span>
        </div>

        {/* Roles permission */}
        <div className="mt-2 flex items-start">
          <Shield size={12} className="mr-1 mt-0.5 flex-shrink-0 text-node-flow-600 dark:text-node-flow-400" />
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.start.roles.label', 'Allowed Roles')}:</span>
            <div className="ml-1 mt-1">{formatAllowedRoles()}</div>
          </div>
        </div>
      </div>

      {/* Output handle */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
      />
    </div>
  );
};

export default memo(StartNode);
