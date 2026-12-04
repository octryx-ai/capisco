import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Shield, X, AlertTriangle, CheckCircle } from 'lucide-react';

const AuthorizationNode = ({ data, isConnectable, id }) => {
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

  // Format roles for display
  const formatRoles = roles => {
    if (!roles || roles.length === 0) return 'Any role';
    if (roles.length <= 2) return roles.join(', ');
    return `${roles[0]}, ${roles[1]}, +${roles.length - 2} more`;
  };

  // Get configuration safely
  const config = data.configuration || {};
  const requiredRoles = config.requiredRoles || [];
  const deniedRoles = config.deniedRoles || [];
  const checkType = config.checkType || 'ANY';
  const customResponses = config.customResponses || {};

  return (
    <div
      className="bg-node-people-100 dark:bg-node-people-900/30 text-node-people-800 dark:text-node-people-200 border-2 border-node-people-500
        dark:border-node-people-600 rounded-md px-4 py-3 min-w-[200px] relative"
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
        className="w-3 h-3 bg-node-people-600 dark:bg-node-people-500 border-2 border-node-people-700 dark:border-node-people-600"
      />

      <div className="flex items-center mb-2">
        <Shield size={16} className="mr-2 text-node-people-700 dark:text-node-people-300" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.authorization.label', 'Authorization')}</div>
      </div>

      {/* Authorization details */}
      <div className="text-xs space-y-1">
        {requiredRoles.length > 0 && (
          <div className="flex items-start">
            <CheckCircle size={12} className="mr-1 mt-0.5 text-green-600 dark:text-green-400 flex-shrink-0" />
            <div>
              <span className="font-medium">Required:</span>
              <div className="text-xs text-node-people-700 dark:text-node-people-300 mt-1">
                {formatRoles(requiredRoles)} ({checkType})
              </div>
            </div>
          </div>
        )}

        {deniedRoles.length > 0 && (
          <div className="flex items-start">
            <AlertTriangle size={12} className="mr-1 mt-0.5 text-red-600 dark:text-red-400 flex-shrink-0" />
            <div>
              <span className="font-medium">Denied:</span>
              <div className="text-xs text-node-people-700 dark:text-node-people-300 mt-1">{formatRoles(deniedRoles)}</div>
            </div>
          </div>
        )}

        {requiredRoles.length === 0 && deniedRoles.length === 0 && (
          <div className="text-xs text-node-people-600 dark:text-node-people-400 italic">No role restrictions configured</div>
        )}

        {customResponses.denied && (
          <div className="text-xs text-node-people-600 dark:text-node-people-400 mt-1 p-1 bg-node-people-50 dark:bg-node-people-800/50 rounded">
            Custom response configured
          </div>
        )}
      </div>

      {/* Success output handle (bottom) */}
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2">
        <div className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
          {translate('componentProps.workflow.node.authorization.authorized', 'Authorized')}
        </div>
        <Handle
          type="source"
          position={Position.Bottom}
          id="authorized"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-green-600 dark:bg-green-500 border-2 border-green-700 dark:border-green-600"
        />
      </div>

      {/* Denied output handle (right, outside but close) */}
      <div className="absolute -right-3 top-1/2 transform translate-x-full -translate-y-1/2">
        <div className="bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
          {translate('componentProps.workflow.node.authorization.denied', 'Denied')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="denied"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-red-600 dark:bg-red-500 border-2 border-red-700 dark:border-red-600 -ml-1.5"
        />
      </div>
    </div>
  );
};

export default memo(AuthorizationNode);
