import React from 'react';

const JoinEditor = ({ node, onChange }) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const setCfg = (patch) => onChange({ configuration: { ...cfg, ...patch } });

  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Join Editor</h3>
      <div className="space-y-4 max-w-2xl">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Join Type</label>
            <select value={cfg.joinType || 'INNER'} onChange={(e)=> setCfg({ joinType: e.target.value })} className="input w-full">
              <option>INNER</option>
              <option>LEFT</option>
              <option>RIGHT</option>
              <option>FULL</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Left Key</label>
            <input type="text" value={cfg.leftKey || ''} onChange={(e)=> setCfg({ leftKey: e.target.value })} className="input w-full" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Right Key</label>
            <input type="text" value={cfg.rightKey || ''} onChange={(e)=> setCfg({ rightKey: e.target.value })} className="input w-full" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Left Alias</label>
            <input type="text" value={cfg.leftAlias || ''} onChange={(e)=> setCfg({ leftAlias: e.target.value })} className="input w-full" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Right Alias</label>
            <input type="text" value={cfg.rightAlias || ''} onChange={(e)=> setCfg({ rightAlias: e.target.value })} className="input w-full" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default JoinEditor;

