import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { ArrowLeftRight } from 'lucide-react';

/**
 * Maps fields from one data model onto another. The first mappings are shown
 * on the node itself, so that the diagram shows what is being translated
 * without opening the dialog.
 */
const MappingNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};
  const mappings = Array.isArray(config.mappings) ? config.mappings : [];
  const visible = mappings.slice(0, 3);

  return (
    <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-4 py-3 min-w-[210px]">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 border-2 border-node-data-700"
      />

      <div className="flex items-center">
        <ArrowLeftRight size={16} className="mr-2 text-node-data-700" />
        <div className="font-semibold text-sm">
          {data.label || translate('componentProps.workflow.node.mapping.label', 'Field mapping')}
        </div>
      </div>

      <div className="mt-2 text-xs">
        {mappings.length === 0 ? (
          <div className="text-node-data-700">
            {translate('componentProps.workflow.node.mapping.empty', 'No mappings yet')}
          </div>
        ) : (
          <>
            {visible.map((m, i) => (
              <div key={i} className="font-mono truncate">
                {m.source || '—'} <span className="text-node-data-500">→</span> {m.target}
              </div>
            ))}
            {mappings.length > visible.length && (
              <div className="text-node-data-600 mt-1">
                +{mappings.length - visible.length} {translate('componentProps.workflow.node.mapping.more', 'more')}
              </div>
            )}
          </>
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

export default memo(MappingNode);
