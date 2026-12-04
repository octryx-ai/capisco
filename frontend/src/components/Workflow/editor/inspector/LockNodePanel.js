import React from 'react';

export default function LockNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Holds a key exclusively for this run. The lock is a field on the record itself, so any store can carry it. If the key is already taken the run waits and
        retries. It is released at every exit - also after a failure - unless you switch that off below.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Datasource ID *</label>
        <input
          type="number"
          value={selectedNode.data?.configuration?.dataSourceId ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data?.configuration, dataSourceId: e.target.value ? Number(e.target.value) : null }
            })
          }
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Table</label>
        <input
          type="text"
          value={selectedNode.data?.configuration?.table || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, table: e.target.value } })}
          className="input w-full font-mono"
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">The table holding the record. Not needed for key-value stores without tables.</p>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Key *</label>
        <textarea
          rows={2}
          value={
            typeof selectedNode.data?.configuration?.key === 'object'
              ? JSON.stringify(selectedNode.data?.configuration?.key)
              : selectedNode.data?.configuration?.key || ''
          }
          onChange={e => {
            // Only take it over when it is valid JSON - a string
            // instead of the object would otherwise only fail
            // at runtime.
            try {
              const value = JSON.parse(e.target.value);
              handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, key: value } });
            } catch (err) {
              /* incomplete input: do not save yet */
            }
          }}
          className="input w-full font-mono"
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          One field, same shape as the protected record, e.g. {'{'}"record_key": "${'{'}recordKey{'}'}"{'}'}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Hold (s)</label>
          <input
            type="number"
            min={1}
            value={selectedNode.data?.configuration?.ttlSeconds ?? 60}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, ttlSeconds: Number(e.target.value) } })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Wait (ms)</label>
          <input
            type="number"
            min={0}
            value={selectedNode.data?.configuration?.timeoutMs ?? 60000}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, timeoutMs: Number(e.target.value) } })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Retry (ms)</label>
          <input
            type="number"
            min={10}
            value={selectedNode.data?.configuration?.retryMs ?? 100}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, retryMs: Number(e.target.value) } })}
            className="input w-full"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Lock field</label>
        <input
          type="text"
          value={selectedNode.data?.configuration?.lockField || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, lockField: e.target.value } })}
          placeholder="locked_until"
          className="input w-full font-mono"
        />
      </div>
      <label className="flex items-center text-xs text-gray-600">
        <input
          type="checkbox"
          checked={selectedNode.data?.configuration?.autoRelease !== false}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, autoRelease: e.target.checked } })}
          className="mr-2"
        />
        Release at the end of the run
      </label>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        The hold time is the safety net: if this run dies, the key becomes free again after it - no manual clean-up needed.
      </p>
    </div>
  );
}
