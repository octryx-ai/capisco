import React from 'react';

export default function DataQueryNodePanel({ ctx }) {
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
                sourceType: ds?.sourceType,
                externalDatabaseName: ds?.externalDatabaseName
              }
            });
          }}
          className="input w-full"
        >
          <option value="">
            {loadingDataSources ? translate('loading', 'Loading...') : translate('componentProps.workflow.editor.choose', 'Choose...')}
          </option>
          {availableDataSources.map(ds => (
            <option key={ds.id} value={ds.id}>
              {ds.name} {ds.sourceType === 'EXTERNAL_DATABASE' ? '(External)' : ''}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">SQL</label>
        <textarea
          value={selectedNode.data.configuration?.query || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              query: e.target.value
            }
          })}
          placeholder={translate('componentProps.workflow.node.dataQuery.sql.placeholder', 'SELECT * FROM table WHERE id = ${id}')}
          className="input w-full h-28 font-mono"
          style={{ fontFamily: 'Monaco, Consolas, \"Courier New\", monospace' }}
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {translate('componentProps.workflow.node.dataQuery.vars', 'Supports ${variable} placeholders.')}
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Mode
        </label>
        <select
          value={selectedNode.data.configuration?.mode || 'read'}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: { ...selectedNode.data.configuration, mode: e.target.value }
          })}
          className="input w-full"
        >
          <option value="read">Read (returns rows)</option>
          <option value="write">Write (returns affected rows)</option>
        </select>
      </div>

      {selectedNode.data.configuration?.mode === 'write' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Parameters (one per line, for each ? in the statement)
          </label>
          <textarea
            value={(selectedNode.data.configuration?.parameters || []).join('\n')}
            onChange={(e) => handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                parameters: e.target.value.split('\n').filter(z => z.trim() !== '')
              }
            })}
            rows={4}
            className="input w-full font-mono"
          />
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Values are passed to the database as parameters, so they cannot change
            the statement. Leave empty to fill placeholders into the statement text.
          </p>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {translate('componentProps.workflow.node.dataQuery.maxRows', 'Max rows')}
        </label>
        <input
          type="number"
          min={0}
          value={selectedNode.data.configuration?.maxRows ?? 100}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              maxRows: parseInt(e.target.value || '0', 10)
            }
          })}
          className="input w-32"
        />
      </div>
    </>
  );
}
