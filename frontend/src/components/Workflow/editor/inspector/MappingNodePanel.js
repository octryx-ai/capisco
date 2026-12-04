import React from 'react';

export default function MappingNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  const mappings = selectedNode.data?.configuration?.mappings || [];
  const setMappings = (next) => handleNodeChange(selectedNode.id, {
    configuration: { ...selectedNode.data?.configuration, mappings: next }
  });
  const updateRow = (index, field, value) => {
    const next = mappings.map((m, i) => i === index ? { ...m, [field]: value } : m);
    setMappings(next);
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Builds a new object field by field. The source can be a variable or a
        path such as item.customer.name. The fallback is used when the source
        is empty.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Target variable</label>
        <input type="text"
          value={selectedNode.data?.configuration?.targetVariable || 'mapped'}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, targetVariable: e.target.value } })}
          className="input w-full font-mono" />
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-medium text-gray-600">Mappings</label>
          <button type="button"
            onClick={() => setMappings([...mappings, { target: '', source: '', default: '' }])}
            className="btn-secondary btn-sm">
            + Add row
          </button>
        </div>
        {mappings.length === 0 ? (
          <p className="text-xs text-gray-500 py-2">No mappings yet.</p>
        ) : (
          <div className="space-y-2">
            {/* One block per mapping: three columns side by side
                do not fit in the narrow sidebar. */}
            {mappings.map((m, index) => (
              <div key={index} className="border border-gray-200 rounded p-2 space-y-1">
                <div className="flex items-center gap-1">
                  <input type="text" value={m.source || ''}
                    onChange={(e) => updateRow(index, 'source', e.target.value)}
                    placeholder="source"
                    className="input input-sm flex-1 min-w-0 font-mono" />
                  <span className="text-gray-500 text-xs shrink-0">to</span>
                  <input type="text" value={m.target || ''}
                    onChange={(e) => updateRow(index, 'target', e.target.value)}
                    placeholder="target"
                    className="input input-sm flex-1 min-w-0 font-mono" />
                  <button type="button"
                    onClick={() => setMappings(mappings.filter((_, i) => i !== index))}
                    title={t('componentProps.workflow.editor.removeMapping', { defaultValue: 'Remove mapping' })}
                    className="btn-icon shrink-0">×</button>
                </div>
                <input type="text" value={m.default || ''}
                  onChange={(e) => updateRow(index, 'default', e.target.value)}
                  placeholder="fallback when the source is empty"
                  className="input input-sm w-full font-mono" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
