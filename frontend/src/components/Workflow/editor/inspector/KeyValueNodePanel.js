import React from 'react';

export default function KeyValueNodePanel({ ctx }) {
  const { availableDataSources, handleNodeChange, loadingDataSources, selectedNode, translate } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {translate('componentProps.workflow.editor.datasource', 'Datasource')}
        </label>
        <select
          value={selectedNode.data.configuration?.dataSourceId || ''}
          onChange={(e) => {
            const newId = e.target.value ? parseInt(e.target.value, 10) : null;
            const ds = availableDataSources.find(d => d.id === newId);
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                dataSourceId: newId,
                dataSourceName: ds?.name || '',
                kvType: ds?.externalDatabaseName,
              }
            });
          }}
          className="input w-full"
        >
          <option value="">
            {loadingDataSources ? translate('loading', 'Loading...') : translate('componentProps.workflow.editor.choose', 'Choose...')}
          </option>
          {availableDataSources
            .filter(ds => ds.sourceType === 'EXTERNAL_DATABASE' && ds.externalApiCategory === 'KEY_VALUE')
            .map(ds => (
              <option key={ds.id} value={ds.id}>
                {ds.name} ({ds.externalDatabaseName})
              </option>
            ))}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Key</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.key || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, key: e.target.value } })}
          placeholder={'order:${order_id}_${tenantid}'}
          className="input w-full font-mono"
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Supports ${'{vars}'}</div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Field (optional)</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.field || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, field: e.target.value } })}
          placeholder={'hash_field (optional)'}
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Operation</label>
        <select
          value={selectedNode.data.configuration?.operation || 'GET'}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, operation: e.target.value } })}
          className="input w-full"
        >
          <option value="GET">GET</option>
          <option value="SET">SET</option>
          <option value="DELETE">DELETE</option>
          <option value="EXPIRE">EXPIRE</option>
          <option value="INCR">INCR</option>
        </select>
      </div>
      { (selectedNode.data.configuration?.operation || 'GET') === 'SET' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Value</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.value || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, value: e.target.value } })}
            placeholder={'value to store (supports ${vars})'}
            className="input w-full font-mono"
          />
        </div>
      )}
      { (selectedNode.data.configuration?.operation || 'GET') === 'EXPIRE' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">TTL (seconds)</label>
          <input
            type="number"
            min={1}
            value={selectedNode.data.configuration?.ttlSeconds || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, ttlSeconds: e.target.value } })}
            placeholder={'e.g. 3600'}
            className="input w-full"
          />
        </div>
      )}
      { (selectedNode.data.configuration?.operation || 'GET') === 'INCR' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Increment By</label>
          <input
            type="number"
            value={selectedNode.data.configuration?.incrementBy || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, incrementBy: e.target.value } })}
            placeholder={'e.g. 1'}
            className="input w-full"
          />
        </div>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Output Variable</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.outputVar || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, outputVar: e.target.value } })}
          placeholder={'kvResult'}
          className="input w-full"
        />
      </div>
    </>
  );
}
