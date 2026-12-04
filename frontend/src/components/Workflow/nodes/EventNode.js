import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Bell, X, Mail, MessageSquare, Webhook, Smartphone, Users, User } from 'lucide-react';

const EventNode = ({ data, isConnectable, id }) => {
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
  const eventType = config.eventType || 'IN_APP';
  const eventScope = config.scope || 'USER';
  const priority = config.priority || 'NORMAL';
  // No fallback title: a node without one does not run, and the canvas should
  // say so rather than show a name nobody wrote.
  const title = config.title || '';
  const targetUsers = config.targetUsers || [];
  const targetRoles = config.targetRoles || [];

  // Get appropriate icon based on event type
  const getEventTypeIcon = () => {
    switch (eventType) {
      case 'EMAIL':
        return <Mail size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
      case 'SLACK':
        return <MessageSquare size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
      case 'WEBHOOK':
        return <Webhook size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
      case 'SMS':
        return <Smartphone size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
      case 'IN_APP':
        return <Bell size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
      default:
        return <Bell size={16} className="mr-2 text-node-io-700 dark:text-node-io-300" />;
    }
  };

  // Get scope icon and description
  const getScopeInfo = () => {
    switch (eventScope) {
      case 'USER':
        return {
          icon: <User size={12} className="mr-1 text-node-io-600 dark:text-node-io-400" />,
          text: targetUsers.length > 0 ? `${targetUsers.length} user${targetUsers.length !== 1 ? 's' : ''}` : 'Specific users'
        };
      case 'ROLE':
        return {
          icon: <Users size={12} className="mr-1 text-node-io-600 dark:text-node-io-400" />,
          text: targetRoles.length > 0 ? `Role: ${targetRoles.slice(0, 2).join(', ')}${targetRoles.length > 2 ? '...' : ''}` : 'Role-based'
        };
      case 'TENANT':
        return {
          icon: <Users size={12} className="mr-1 text-node-io-600 dark:text-node-io-400" />,
          text: 'All tenant users'
        };
      case 'CUSTOM':
        return {
          icon: <Users size={12} className="mr-1 text-node-io-600 dark:text-node-io-400" />,
          text: 'Custom targets'
        };
      default:
        return {
          icon: <User size={12} className="mr-1 text-node-io-600 dark:text-node-io-400" />,
          text: 'Unknown scope'
        };
    }
  };

  // Get priority badge color
  const getPriorityColor = priority => {
    switch (priority) {
      case 'LOW':
        return 'bg-gray-100 text-gray-700 dark:bg-gray-800/50 dark:text-gray-300';
      case 'NORMAL':
        return 'bg-blue-100 text-blue-700 dark:bg-blue-800/50 dark:text-blue-300';
      case 'HIGH':
        return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-800/50 dark:text-yellow-300';
      case 'URGENT':
        return 'bg-red-100 text-red-700 dark:bg-red-800/50 dark:text-red-300';
      default:
        return 'bg-blue-100 text-blue-700 dark:bg-blue-800/50 dark:text-blue-300';
    }
  };

  const scopeInfo = getScopeInfo();

  return (
    <div
      className="bg-node-io-100 dark:bg-node-io-900/30 text-node-io-800 dark:text-node-io-200 border-2 border-node-io-500 dark:border-node-io-600 rounded-md
        px-4 py-3 min-w-[200px] relative"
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
        className="w-3 h-3 bg-node-io-600 dark:bg-node-io-500 border-2 border-node-io-700 dark:border-node-io-600"
      />

      <div className="flex items-center mb-2">
        {getEventTypeIcon()}
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.event.label', 'Event')}</div>
      </div>

      {/* Event details */}
      <div className="text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">Type:</span>
          <span className="text-node-io-700 dark:text-node-io-300 font-mono bg-node-io-50 dark:bg-node-io-800/50 px-1.5 py-0.5 rounded">{eventType}</span>
        </div>

        <div className="flex items-start">
          <span className="font-medium mr-1">Title:</span>
          <div className={`text-xs flex-1 ${title ? 'text-node-io-700 dark:text-node-io-300' : 'text-red-700 dark:text-red-300'}`}>
            {title ? (title.length > 20 ? `${title.substring(0, 20)}...` : title) : translate('componentProps.workflow.node.event.titleMissing', 'not set')}
          </div>
        </div>

        <div className="flex items-center">
          {scopeInfo.icon}
          <div>
            <span className="font-medium">Scope:</span>
            <div className="text-xs text-node-io-700 dark:text-node-io-300">{scopeInfo.text}</div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-medium">Priority:</span>
          <span className={`text-xs px-1.5 py-0.5 rounded ${getPriorityColor(priority)}`}>{priority}</span>
        </div>

        <div className="text-node-io-600 dark:text-node-io-400 text-xs mt-2 pt-1 border-t border-node-io-200 dark:border-node-io-700">
          Triggers notification/event
        </div>

        {/* Output Variables */}
        <div className="text-xs mt-2 pt-1 border-t border-node-io-200 dark:border-node-io-700">
          <div className="text-node-io-600 dark:text-node-io-400 font-medium mb-1">Output Variables:</div>
          <div className="text-node-io-700 dark:text-node-io-300 font-mono space-y-1">
            <div>eventTriggered: true</div>
            <div>lastEventId: "uuid"</div>
          </div>
        </div>
      </div>

      {/* Single output handle - events don't block workflow */}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-io-600 dark:bg-node-io-500 border-2 border-node-io-700 dark:border-node-io-600"
      />
    </div>
  );
};

export default memo(EventNode);
