import React, { memo, useState } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { RefreshCw, ChevronDown, ChevronUp, Code } from 'lucide-react';

const DataTransformNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDetails, setShowDetails] = useState(false);
  const [showDeleteButton, setShowDeleteButton] = useState(false);

  // Format transformation preview
  const formatTransformPreview = () => {
    if (!data.transformations || !data.transformations.length) {
      return null;
    }

    // Show up to 3 transformations as a preview
    return (
      data.transformations
        .slice(0, 3)
        .map((t, i) => {
          if (t.type === 'rename') {
            return `${t.from} → ${t.to}`;
          } else if (t.type === 'remove') {
            return `remove "${t.field}"`;
          } else if (t.type === 'extract') {
            return `extract ${t.field}`;
          } else {
            return t.type;
          }
        })
        .join(', ') + (data.transformations.length > 3 ? ` +${data.transformations.length - 3} more` : '')
    );
  };

  const handleDelete = event => {
    event.stopPropagation();
    if (data.onDelete) {
      data.onDelete(id);
    }
  };

  return (
    <div
      className="bg-node-data-100 text-node-data-800 dark:bg-node-data-900/30 dark:text-node-data-300 border-2 border-node-data-500 rounded-md px-4 py-3
        min-w-[180px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      {/* Input handle */}
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="w-3 h-3 bg-node-data-600 border-2 border-node-data-700" />

      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <RefreshCw size={16} className="mr-2 text-node-data-700" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.dataTransform.label', 'Data Transform')}</div>
        </div>

        <button onClick={() => setShowDetails(!showDetails)} className="text-node-data-700 hover:text-node-data-800">
          {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {/* Delete button */}
        {showDeleteButton && (
          <button
            onClick={handleDelete}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        )}
      </div>

      {/* Transform details - always visible summary */}
      <div className="mt-1 text-xs">
        {data.description && <div className="italic text-node-data-600 mb-1">{data.description}</div>}

        {data.transformMode && (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.dataTransform.mode', 'Mode')}:</span>
            <span className="ml-1">
              {data.transformMode === 'map'
                ? translate('componentProps.workflow.node.dataTransform.mode.map', 'Map')
                : data.transformMode === 'filter'
                  ? translate('componentProps.workflow.node.dataTransform.mode.filter', 'Filter')
                  : data.transformMode === 'restructure'
                    ? translate('componentProps.workflow.node.dataTransform.mode.restructure', 'Restructure')
                    : data.transformMode}
            </span>
          </div>
        )}

        {data.transformations && data.transformations.length > 0 && (
          <div className="mt-1">
            <span className="font-medium">{translate('componentProps.workflow.node.dataTransform.transformations', 'Transformations')}:</span>
            <div className="mt-1 italic">{formatTransformPreview()}</div>
          </div>
        )}
      </div>

      {/* Expanded details */}
      {showDetails && (
        <div className="mt-2 pt-2 border-t border-node-data-200">
          {/* Custom script or transformation rules */}
          {data.transformMode === 'custom' && data.mapFunction && (
            <div>
              <div className="flex items-center">
                <Code size={14} className="mr-1 text-node-data-700" />
                <span className="font-medium">{translate('componentProps.workflow.node.dataTransform.script', 'Custom Script')}:</span>
              </div>
              <div className="mt-1 bg-node-data-50 rounded p-2 font-mono text-xs max-h-40 overflow-y-auto">
                <pre className="whitespace-pre-wrap">{data.mapFunction}</pre>
              </div>
            </div>
          )}

          {/* Detailed transformations list */}
          {data.transformations && data.transformations.length > 0 && data.transformMode !== 'custom' && (
            <div>
              <div className="font-medium mb-1">{translate('componentProps.workflow.node.dataTransform.transformationList', 'Transformation Steps')}:</div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {data.transformations.map((transform, idx) => (
                  <div key={idx} className="bg-node-data-50 rounded p-1 text-xs flex items-center">
                    <span className="w-5 h-5 rounded-full bg-node-data-200 flex items-center justify-center text-node-data-800 mr-2">{idx + 1}</span>
                    <span className="font-medium">{transform.type}:</span>
                    {transform.type === 'rename' && (
                      <span className="ml-1">
                        {transform.from} → {transform.to}
                      </span>
                    )}
                    {transform.type === 'remove' && <span className="ml-1">remove "{transform.field}"</span>}
                    {transform.type === 'extract' && (
                      <span className="ml-1">
                        extract from {transform.source} to {transform.target}
                      </span>
                    )}
                    {transform.type === 'filter' && <span className="ml-1">where {transform.condition}</span>}
                    {transform.type === 'format' && (
                      <span className="ml-1">
                        {transform.field} as {transform.format}
                      </span>
                    )}
                    {transform.type === 'compute' && (
                      <span className="ml-1">
                        {transform.target} = {transform.expression}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Input schema if defined */}
          {data.inputSchema && (
            <div className="mt-2">
              <div className="font-medium mb-1">{translate('componentProps.workflow.node.dataTransform.inputSchema', 'Input Schema')}:</div>
              <div className="bg-node-data-50 p-1 rounded text-xs font-mono">
                {typeof data.inputSchema === 'string' ? data.inputSchema : JSON.stringify(data.inputSchema, null, 2)}
              </div>
            </div>
          )}

          {/* Output schema if defined */}
          {data.outputSchema && (
            <div className="mt-2">
              <div className="font-medium mb-1">{translate('componentProps.workflow.node.dataTransform.outputSchema', 'Output Schema')}:</div>
              <div className="bg-node-data-50 p-1 rounded text-xs font-mono">
                {typeof data.outputSchema === 'string' ? data.outputSchema : JSON.stringify(data.outputSchema, null, 2)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Output handle */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 border-2 border-node-data-700"
      />
    </div>
  );
};

export default memo(DataTransformNode);
