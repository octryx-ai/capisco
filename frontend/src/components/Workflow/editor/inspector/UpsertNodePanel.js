import React from 'react';

export default function UpsertNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Updates first and inserts only if no row was affected. Values are passed as parameters, so quotes or special characters in the data cannot change the
        statement.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Data source ID *</label>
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
        <label className="block text-xs font-medium text-gray-600 mb-1">Table *</label>
        <input
          type="text"
          value={selectedNode.data?.configuration?.table || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, table: e.target.value } })}
          className="input w-full font-mono"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Key columns * (comma separated)</label>
        <input
          type="text"
          value={(selectedNode.data?.configuration?.keyColumns || []).join(', ')}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data?.configuration,
                keyColumns: e.target.value
                  .split(',')
                  .map(x => x.trim())
                  .filter(Boolean)
              }
            })
          }
          className="input w-full font-mono"
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Decides whether a record already exists.</p>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Values (JSON: column to value)</label>
        <textarea
          value={JSON.stringify(selectedNode.data?.configuration?.values || {}, null, 2)}
          onChange={e => {
            try {
              const parsed = JSON.parse(e.target.value);
              handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, values: parsed } });
            } catch (err) {
              // only take it over once it is valid JSON
            }
          }}
          rows={6}
          className="input w-full font-mono"
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Variables are filled in with ${'{'}var{'}'}. Key columns must be included.
        </p>
      </div>
    </div>
  );
}
