import React from 'react';

const FunctionEditor = ({ node, onChange, availableVariables = [] }) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const setCfg = (patch) => onChange({ configuration: { ...cfg, ...patch } });

  const varControl = (
    Array.isArray(availableVariables) && availableVariables.length > 0 ? (
      <select
        value={cfg.inputVar || ''}
        onChange={(e)=> setCfg({ inputVar: e.target.value })}
        className="input w-full"
      >
        <option value="">(select variable)</option>
        {availableVariables.map(v => {
          const name = typeof v === 'string' ? v : (v?.name || '');
          return <option key={name} value={name}>{name}</option>;
        })}
      </select>
    ) : (
      <input
        type="text"
        value={cfg.inputVar || ''}
        onChange={(e)=> setCfg({ inputVar: e.target.value })}
        className="input w-full"
      />
    )
  );

  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Function Editor</h3>
      <div className="space-y-4 max-w-2xl">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Operation</label>
            <select
              value={cfg.operation || ''}
              onChange={(e)=> setCfg({ operation: e.target.value })}
              className="input w-full"
            >
              <option value="">Choose...</option>
              <option value="TO_UPPER">TO_UPPER</option>
              <option value="TO_LOWER">TO_LOWER</option>
              <option value="TRIM">TRIM</option>
              <option value="REPLACE">REPLACE</option>
              <option value="REGEX_REPLACE">REGEX_REPLACE</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Value from (variable or path)</label>
            {varControl}
          </div>
        </div>
        {(cfg.operation || '').includes('REPLACE') && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Pattern</label>
              <input type="text" value={cfg.pattern || ''} onChange={(e)=> setCfg({ pattern: e.target.value })} className="input w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Replacement</label>
              <input type="text" value={cfg.replacement || ''} onChange={(e)=> setCfg({ replacement: e.target.value })} className="input w-full" />
            </div>
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Also keep the result as (optional)</label>
          <input type="text" value={cfg.resultVar || ''} onChange={(e)=> setCfg({ resultVar: e.target.value })} className="input w-full" />
        </div>
      </div>
    </div>
  );
};

export default FunctionEditor;

