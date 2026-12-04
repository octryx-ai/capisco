import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Globe } from 'lucide-react';

const HttpRequestNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');

  return (
    <div className="bg-node-io-100 text-node-io-800 dark:bg-node-io-900/30 dark:text-node-io-300 border-2 border-node-io-500 rounded-md px-4 py-3 min-w-[180px]">
      {/* Input handle */}
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="w-3 h-3 bg-node-io-600 border-2 border-node-io-700" />

      <div className="flex items-center">
        <Globe size={16} className="mr-2 text-node-io-700" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.http.label', 'HTTP Request')}</div>
      </div>

      {data.configuration?.connection && (
        <div className="mt-1 text-xs">
          <span className="font-medium">{translate('componentProps.workflow.node.http.connection', 'Connection')}:</span>
          <span className="ml-1 font-mono">{data.configuration.connection}</span>
        </div>
      )}

      {(data.configuration?.url || data.endpoint) && (
        <div className="mt-1 text-xs bg-node-io-50 p-1 rounded">
          <code>{data.configuration?.url || data.endpoint}</code>
        </div>
      )}

      <div className="mt-1 text-xs">
        <span className="font-medium">{translate('componentProps.workflow.node.http.method', 'Method')}:</span>
        <span className="ml-1 uppercase font-mono">{data.configuration?.method || data.method || 'GET'}</span>
      </div>

      {/* HTTP status code based outputs */}
      <div className="absolute -right-12 top-1/4 transform translate-x-full">
        <div className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded-md mb-1">
          {translate('componentProps.workflow.node.http.success', 'Success (2xx)')}
        </div>
        <Handle type="source" position={Position.Right} id="success" isConnectable={isConnectable} className="w-3 h-3 bg-green-600 border-2 border-green-700" />
      </div>

      <div className="absolute -right-12 top-2/4 transform translate-x-full">
        <div className="bg-amber-100 text-amber-800 text-xs px-2 py-1 rounded-md mb-1">
          {translate('componentProps.workflow.node.http.redirect', 'Redirect (3xx)')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="redirect"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-amber-600 border-2 border-amber-700"
        />
      </div>

      <div className="absolute -right-12 bottom-1/4 transform translate-x-full">
        <div className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-md mb-1">
          {translate('componentProps.workflow.node.http.error', 'Error (4xx/5xx)')}
        </div>
        <Handle type="source" position={Position.Right} id="error" isConnectable={isConnectable} className="w-3 h-3 bg-red-600 border-2 border-red-700" />
      </div>

      {/* Timeout handle */}
      <Handle type="source" position={Position.Bottom} id="timeout" isConnectable={isConnectable} className="w-3 h-3 bg-gray-600 border-2 border-gray-700" />
      <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-full">
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{translate('componentProps.workflow.node.http.timeout', 'Timeout')}</div>
      </div>
    </div>
  );
};

export default memo(HttpRequestNode);
