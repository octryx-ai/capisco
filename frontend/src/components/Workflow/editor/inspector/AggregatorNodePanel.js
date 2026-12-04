import React from 'react';

export default function AggregatorNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Group By (comma separated)</label>
        <input
          type="text"
          value={(selectedNode.data.configuration?.groupBy || []).join(',')}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                groupBy: e.target.value
                  .split(',')
                  .map(s => s.trim())
                  .filter(Boolean)
              }
            })
          }
          placeholder={'field1, field2'}
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Aggregations (JSON)</label>
        <textarea
          rows={4}
          value={JSON.stringify(selectedNode.data.configuration?.aggregations || [], null, 2)}
          onChange={e => {
            let v = [];
            try {
              v = JSON.parse(e.target.value || '[]');
            } catch {
              /* ignore */
            }
            handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, aggregations: Array.isArray(v) ? v : [] } });
          }}
          className="input input-sm w-full font-mono"
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Example: [{'{'}"type":"sum","field":"amount","as":"total"{'}'}]
        </div>
      </div>
    </>
  );
}
