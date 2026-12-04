import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Save } from 'lucide-react';

/**
 * Inserts or updates - depending on whether the record already exists.
 * The key columns are shown on the node, so that the diagram makes visible
 * straight away what that decision rests on.
 */
const UpsertNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};
  const keys = Array.isArray(config.keyColumns) ? config.keyColumns : [];

  return (
    <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-4 py-3 min-w-[200px]">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 border-2 border-node-data-700"
      />

      <div className="flex items-center">
        <Save size={16} className="mr-2 text-node-data-700" />
        <div className="font-semibold text-sm">
          {data.label || translate('componentProps.workflow.node.upsert.label', 'Insert or update')}
        </div>
      </div>

      <div className="mt-2 text-xs space-y-1">
        {config.table ? (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.upsert.table', 'Table')}:</span>{' '}
            <span className="bg-node-data-100 px-1.5 py-0.5 rounded font-mono">{config.table}</span>
          </div>
        ) : (
          <div className="text-node-data-700">
            {translate('componentProps.workflow.node.upsert.noTable', 'No table configured yet')}
          </div>
        )}
        {keys.length > 0 && (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.upsert.keys', 'Key')}:</span>{' '}
            <span className="font-mono">{keys.join(', ')}</span>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 border-2 border-node-data-700"
      />
    </div>
  );
};

export default memo(UpsertNode);
