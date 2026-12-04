import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { UserCheck, X, Clock, Users, AlertTriangle } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const ApprovalNode = ({ data, isConnectable, id }) => {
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

  // Get configuration safely
  const config = data.configuration || {};
  const approvalType = config.approvalType || 'REVIEW';
  const requiredRoles = config.requiredRoles || [];
  const allowSelfApproval = config.allowSelfApproval || false;
  const expirationHours = config.expirationHours;
  const title = config.title || 'Approval Required';

  // Get appropriate icon based on approval type
  const getApprovalIcon = () => {
    switch (approvalType) {
      case 'REVIEW':
        return <UserCheck size={16} className="mr-2 text-node-people-700 dark:text-node-people-300" />;
      case 'MANUAL_CONFIRMATION':
        return <Users size={16} className="mr-2 text-node-people-700 dark:text-node-people-300" />;
      case 'EXTERNAL':
        return <AlertTriangle size={16} className="mr-2 text-node-people-700 dark:text-node-people-300" />;
      default:
        return <UserCheck size={16} className="mr-2 text-node-people-700 dark:text-node-people-300" />;
    }
  };

  // Format roles for display
  const formatRoles = roles => {
    if (!roles || roles.length === 0) return 'Any user';
    if (roles.length <= 2) return roles.join(', ');
    return `${roles[0]}, ${roles[1]}, +${roles.length - 2} more`;
  };

  // Get approval type display name
  const getApprovalTypeDisplay = type => {
    switch (type) {
      case 'REVIEW':
        return 'Review';
      case 'MANUAL_CONFIRMATION':
        return 'Manual';
      case 'EXTERNAL':
        return 'External';
      default:
        return 'Review';
    }
  };

  return (
    <div
      className="bg-node-people-100 dark:bg-node-people-900/30 text-node-people-800 dark:text-node-people-200 border-2 border-node-people-500
        dark:border-node-people-600 rounded-md px-4 py-3 min-w-[220px] relative"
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
        {getApprovalIcon()}
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.approval.label', 'Approval')}</div>
      </div>

      {/* Approval details */}
      <div className="text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">Type:</span>
          <span className="text-node-people-700 dark:text-node-people-300 font-mono bg-node-people-50 dark:bg-node-people-800/50 px-1.5 py-0.5 rounded">
            {getApprovalTypeDisplay(approvalType)}
          </span>
        </div>

        <div className="flex items-start">
          <span className="font-medium mr-1">Title:</span>
          <div className="text-xs text-node-people-700 dark:text-node-people-300 flex-1">{title.length > 25 ? `${title.substring(0, 25)}...` : title}</div>
        </div>

        {requiredRoles.length > 0 && (
          <div className="flex items-start">
            <Users size={12} className="mr-1 mt-0.5 text-node-people-600 dark:text-node-people-400 flex-shrink-0" />
            <div>
              <span className="font-medium">Roles:</span>
              <div className="text-xs text-node-people-700 dark:text-node-people-300 mt-1">{formatRoles(requiredRoles)}</div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="font-medium">Self-approval:</span>
          <span
            className={`text-xs px-1.5 py-0.5 rounded ${
              allowSelfApproval
                ? 'bg-green-100 text-green-700 dark:bg-green-800/50 dark:text-green-300'
                : 'bg-red-100 text-red-700 dark:bg-red-800/50 dark:text-red-300'
            }`}
          >
            {allowSelfApproval ? 'Allowed' : 'Forbidden'}
          </span>
        </div>

        {expirationHours && (
          <div className="flex items-center justify-between">
            <Clock size={12} className="mr-1 text-node-people-600 dark:text-node-people-400" />
            <div>
              <span className="font-medium">Expires:</span>
              <span className="ml-1 text-node-people-700 dark:text-node-people-300 font-mono">{expirationHours}h</span>
            </div>
          </div>
        )}

        <div className="text-node-people-600 dark:text-node-people-400 text-xs mt-2 pt-1 border-t border-node-people-200 dark:border-node-people-700">
          Workflow pauses until approved
        </div>

        {/* Output Variables */}
        <div className="text-xs mt-2 pt-1 border-t border-node-people-200 dark:border-node-people-700">
          <div className="text-node-people-600 dark:text-node-people-400 font-medium mb-1">Output Variables:</div>
          <div className="text-node-people-700 dark:text-node-people-300 font-mono space-y-1">
            <div>approvalStatus: "pending"</div>
            <div>workflowPaused: true</div>
          </div>
        </div>
      </div>

      {/* Approved output handle */}
      <div className="absolute -bottom-6 left-1/4 transform -translate-x-1/2">
        <div className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
          {translate('componentProps.workflow.node.approval.approved', 'Approved')}
        </div>
        <Handle
          type="source"
          position={Position.Bottom}
          id="approved"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-green-600 dark:bg-green-500 border-2 border-green-700 dark:border-green-600"
        />
      </div>

      {/* Rejected output handle */}
      <div className="absolute -bottom-6 right-1/4 transform translate-x-1/2">
        <div className="bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
          {translate('componentProps.workflow.node.approval.rejected', 'Rejected')}
        </div>
        <Handle
          type="source"
          position={Position.Bottom}
          id="rejected"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-red-600 dark:bg-red-500 border-2 border-red-700 dark:border-red-600"
        />
      </div>

      {/* Expired/Timeout handle if expiration is configured */}
      {expirationHours && (
        <div className="absolute -right-3 top-1/2 transform translate-x-full -translate-y-1/2">
          <div className="bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
            {translate('componentProps.workflow.node.approval.expired', 'Expired')}
          </div>
          <Handle
            type="source"
            position={Position.Right}
            id="expired"
            isConnectable={isConnectable}
            className="w-3 h-3 bg-amber-600 dark:bg-amber-600 border-2 border-amber-700 dark:border-amber-700"
          />
        </div>
      )}
    </div>
  );
};

export default memo(ApprovalNode);
