import React from 'react';

const defaultTransform = { type: 'rename', from: '', to: '' };

const TransformEditor = ({ node, onChange, availableVariables = [] }) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const transforms = Array.isArray(cfg.transformations) ? cfg.transformations : [];
  const setCfg = patch => onChange({ configuration: { ...cfg, ...patch } });

  const addTransform = () => setCfg({ transformations: [...transforms, { ...defaultTransform }] });
  const removeTransform = idx => setCfg({ transformations: transforms.filter((_, i) => i !== idx) });
  const setTransform = (idx, field, value) => setCfg({ transformations: transforms.map((t, i) => (i === idx ? { ...t, [field]: value } : t)) });

  const varSelect = (value, onChange) =>
    Array.isArray(availableVariables) && availableVariables.length > 0 ? (
      <select value={value || ''} onChange={onChange} className="input input-sm w-full">
        <option value="">(select variable)</option>
        {availableVariables.map(v => {
          const name = typeof v === 'string' ? v : v?.name || '';
          return (
            <option key={name} value={name}>
              {name}
            </option>
          );
        })}
      </select>
    ) : (
      <input type="text" value={value || ''} onChange={onChange} className="input input-sm w-full" />
    );

  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Transform Editor</h3>
      <div className="space-y-4 max-w-4xl">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Input Variable</label>
            {varSelect(cfg.inputVar || '', e => setCfg({ inputVar: e.target.value }))}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Output Variable</label>
            <input type="text" value={cfg.outputVar || ''} onChange={e => setCfg({ outputVar: e.target.value })} className="input input-sm w-full" />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="font-medium">Transformations</div>
            <button onClick={addTransform} className="btn-secondary btn-sm">
              Add
            </button>
          </div>
          <div className="space-y-2">
            {transforms.length === 0 && <div className="text-sm text-gray-500 dark:text-gray-400">No transformations</div>}
            {transforms.map((t, idx) => (
              <div key={idx} className="grid grid-cols-6 gap-2 items-center">
                <select value={t.type || 'rename'} onChange={e => setTransform(idx, 'type', e.target.value)} className="input input-sm">
                  <option value="rename">rename</option>
                  <option value="remove">remove</option>
                  <option value="extract">extract</option>
                  <option value="filter">filter</option>
                  <option value="format">format</option>
                  <option value="compute">compute</option>
                </select>
                {/* From / Field / Source */}
                {['rename', 'extract'].includes(t.type) && (
                  <input
                    type="text"
                    value={t.from || t.source || ''}
                    onChange={e => setTransform(idx, t.type === 'extract' ? 'source' : 'from', e.target.value)}
                    placeholder={t.type === 'extract' ? 'source.path' : 'from'}
                    className="input input-sm"
                  />
                )}
                {t.type === 'remove' && (
                  <input
                    type="text"
                    value={t.field || ''}
                    onChange={e => setTransform(idx, 'field', e.target.value)}
                    placeholder="field"
                    className="input input-sm"
                  />
                )}
                {/* To / Target */}
                {['rename', 'extract', 'compute'].includes(t.type) && (
                  <input
                    type="text"
                    value={t.to || t.target || ''}
                    onChange={e => setTransform(idx, t.type === 'compute' ? 'target' : t.type === 'extract' ? 'target' : 'to', e.target.value)}
                    placeholder={t.type === 'compute' ? 'target' : 'to'}
                    className="input input-sm"
                  />
                )}
                {/* Expression / Condition / Format */}
                {t.type === 'compute' && (
                  <input
                    type="text"
                    value={t.expression || ''}
                    onChange={e => setTransform(idx, 'expression', e.target.value)}
                    placeholder="expression (supports ${var})"
                    className="input input-sm col-span-2 font-mono"
                  />
                )}
                {t.type === 'filter' && (
                  <input
                    type="text"
                    value={t.condition || ''}
                    onChange={e => setTransform(idx, 'condition', e.target.value)}
                    placeholder="condition (e.g. ${'${amount} > 100'})"
                    className="input input-sm col-span-3 font-mono"
                  />
                )}
                {t.type === 'format' && (
                  <>
                    <input
                      type="text"
                      value={t.field || ''}
                      onChange={e => setTransform(idx, 'field', e.target.value)}
                      placeholder="field"
                      className="input input-sm"
                    />
                    <select value={t.format || 'upper'} onChange={e => setTransform(idx, 'format', e.target.value)} className="input input-sm">
                      <option value="upper">upper</option>
                      <option value="lower">lower</option>
                      <option value="trim">trim</option>
                    </select>
                  </>
                )}
                <button onClick={() => removeTransform(idx)} className="btn-link-danger">
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransformEditor;
