import React, { memo, useState } from 'react';
import { Handle, Position } from 'reactflow';
import { Grid, X } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const DecisionTableNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const cfg = data.configuration || {};
  const tableName = cfg.tableName || translate('componentProps.workflow.node.decisionTable.defaultName', 'Decision Table');
  const inputs = cfg.inputs || [];
  const outputs = cfg.outputs || [];
  const rules = cfg.rules || [];

  const openEditor = () => {
    if (data.onOpenEditor) data.onOpenEditor(id, 'decisionTable');
  };

  return (
    <div
      className="bg-node-logic-100 dark:bg-node-logic-900/30 text-node-logic-800 dark:text-node-logic-200 border-2 border-node-logic-500
        dark:border-node-logic-600 rounded-md px-4 py-3 min-w-[240px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-logic-600 dark:bg-node-logic-500 border-2 border-node-logic-700 dark:border-node-logic-600"
      />
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <Grid size={16} className="mr-2 text-node-logic-700 dark:text-node-logic-300" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.decisionTable.label', 'Decision Table')}</div>
        </div>
        {showDeleteButton && (
          <button
            onClick={() => data.onDelete && data.onDelete(id)}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="mt-2 text-xs space-y-1">
        <div className="font-medium">{tableName}</div>
        <div className="text-gray-600 dark:text-gray-300">
          {inputs.length} inputs • {outputs.length} outputs • {rules.length} rules
        </div>
        <div className="flex justify-end">
          <button
            onClick={openEditor}
            className="px-2 py-1 bg-node-logic-100 dark:bg-node-logic-800/50 text-node-logic-800 dark:text-node-logic-200 rounded text-xs
              hover:bg-node-logic-200"
          >
            {translate('componentProps.workflow.node.decisionTable.openEditor', 'Open Editor')}
          </button>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-logic-600 dark:bg-node-logic-500 border-2 border-node-logic-700 dark:border-node-logic-600"
      />
    </div>
  );
};

export default memo(DecisionTableNode);
