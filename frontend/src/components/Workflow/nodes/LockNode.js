import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Lock } from 'lucide-react';

/**
 * Locks a key for the duration of the workflow via a field ON THE RECORD, so every store can carry it; a locked key is waited for and retried.
 * The release is registered as a clean-up action that runs at EVERY exit, so concurrent runs on one key never overwrite each other.
 */
const LockNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};
  const asText = value => {
    if (value === null || value === undefined || value === '') return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  };
  const entryKey = asText(config.key);
  const withoutApproval = config.autoRelease === false;

  return (
    <div
      className="bg-node-control-50 dark:bg-node-control-900/30 text-node-control-900 dark:text-node-control-100 border-2 border-node-control-500
      dark:border-node-control-600 rounded-md px-4 py-3 min-w-[210px]"
    >
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700" />

      <div className="flex items-center">
        <Lock size={16} className="mr-2 text-node-control-700 dark:text-node-control-300" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.lock.label', 'Lock key')}</div>
      </div>

      <div className="mt-2 text-xs space-y-1">
        {config.table && (
          <div className="flex items-center justify-between">
            <span className="font-medium">{translate('componentProps.workflow.node.lock.table', 'Table')}:</span>
            <span className="font-mono truncate max-w-[130px]" title={config.table}>
              {config.table}
            </span>
          </div>
        )}
        {entryKey ? (
          <div className="font-mono truncate" title={entryKey}>
            {entryKey}
          </div>
        ) : (
          <div className="text-node-control-700 dark:text-node-control-300">
            {translate('componentProps.workflow.node.lock.noKey', 'No key configured yet')}
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="font-medium">{translate('componentProps.workflow.node.lock.wait', 'Wait')}:</span>
          <span className="font-mono">{config.timeoutMs || 60000} ms</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium">{translate('componentProps.workflow.node.lock.hold', 'Hold')}:</span>
          <span className="font-mono">{config.ttlSeconds || 60} s</span>
        </div>
        {/* Without automatic release the lock persists until the hold time
            expires - that has to be visible in the diagram. */}
        {withoutApproval && (
          <div className="text-node-control-800 dark:text-node-control-200 bg-node-control-100 dark:bg-node-control-800/40 rounded px-2 py-0.5">
            {translate('componentProps.workflow.node.lock.noRelease', 'Stays locked until it expires')}
          </div>
        )}
      </div>

      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700" />
    </div>
  );
};

export default memo(LockNode);
