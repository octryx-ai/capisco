import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { MessageSquare, X, FileText, AlertCircle, CheckCircle } from 'lucide-react';
import { formatJsonPreview } from '../../../utils/responseTemplateCodec';

const ResponseNode = ({ data, isConnectable, id }) => {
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
  const hasResponseTemplate = config.responseTemplate;

  // Get response preview for template
  const getResponsePreview = template => {
    if (!template) return null;

    // Handle object templates (new format)
    if (typeof template === 'object') {
      const keys = Object.keys(template);
      if (keys.length === 0) return 'Empty template';
      if (keys.length <= 3) return `${keys.join(', ')}`;
      return `${keys[0]}, ${keys[1]}, +${keys.length - 2} more`;
    }

    // Handle string templates (legacy format)
    if (typeof template === 'string') {
      // If it's a JSON string, try to parse and show keys
      try {
        const parsed = JSON.parse(template);
        const keys = Object.keys(parsed);
        if (keys.length <= 3) return `${keys.join(', ')}`;
        return `${keys[0]}, ${keys[1]}, +${keys.length - 2} more`;
      } catch {
        // Not JSON, show truncated string
        return template.length > 30 ? `${template.substring(0, 30)}...` : template;
      }
    }

    return String(template);
  };

  // Get template field count
  const getTemplateFieldCount = template => {
    if (!template) return 0;

    if (typeof template === 'object') {
      return Object.keys(template).length;
    }

    if (typeof template === 'string') {
      try {
        const parsed = JSON.parse(template);
        return Object.keys(parsed).length;
      } catch {
        return 0;
      }
    }

    return 0;
  };

  return (
    <div
      className="bg-node-flow-100 dark:bg-node-flow-900/30 text-node-flow-800 dark:text-node-flow-200 border-2 border-node-flow-500 dark:border-node-flow-600
        rounded-md px-4 py-3 min-w-[180px] relative"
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
        <MessageSquare size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.response.label', 'Response')}</div>
      </div>

      {/* Response configuration details */}
      <div className="text-xs space-y-2">
        {hasResponseTemplate && (
          <div className="bg-node-flow-50 dark:bg-node-flow-800/30 p-2 rounded">
            <div className="flex items-start">
              <FileText size={12} className="mr-1 mt-0.5 text-node-flow-600 dark:text-node-flow-400 flex-shrink-0" />
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-medium text-node-flow-700 dark:text-node-flow-300 truncate">Response Template</span>
                  <span className="text-node-flow-600 dark:text-node-flow-400 text-xs whitespace-nowrap flex-shrink-0">
                    {getTemplateFieldCount(hasResponseTemplate)} fields
                  </span>
                </div>
                <div className="text-xs text-node-flow-700 dark:text-node-flow-300 bg-white dark:bg-node-flow-900/50 px-2 py-1 rounded font-mono">
                  {getResponsePreview(hasResponseTemplate)}
                </div>
              </div>
            </div>
          </div>
        )}

        {!hasResponseTemplate && (
          <div
            className="flex items-center justify-center text-xs text-node-flow-600 dark:text-node-flow-400 italic bg-node-flow-50 dark:bg-node-flow-800/30 p-2
            rounded"
          >
            <MessageSquare size={12} className="mr-1" />
            No response template configured
          </div>
        )}

        {/* Template summary */}
        {hasResponseTemplate && (
          <div className="text-[11px] text-node-flow-600 dark:text-node-flow-400 pt-1.5 border-t border-node-flow-200 dark:border-node-flow-700">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium truncate">Final Output</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0">
                <CheckCircle size={11} />
                JSON
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Output handle (this is typically the final node, but could connect to logging/audit) */}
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

export default memo(ResponseNode);
