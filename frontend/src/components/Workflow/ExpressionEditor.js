import React from 'react';

const ExpressionEditor = ({ node, onChange }) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Expression Editor</h3>
      <div className="space-y-3 max-w-2xl">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Expression</label>
          <input
            type="text"
            value={cfg.expression || ''}
            onChange={(e) => onChange({ configuration: { ...cfg, expression: e.target.value } })}
            placeholder={'e.g. ${amount}'}
            className="input w-full font-mono"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Result Variable</label>
          <input
            type="text"
            value={cfg.resultVar || ''}
            onChange={(e) => onChange({ configuration: { ...cfg, resultVar: e.target.value } })}
            placeholder={'resultVar'}
            className="input w-full"
          />
        </div>
        <div className="text-xs text-gray-600 bg-gray-50 border p-2 rounded">
          <div className="font-medium">Tips</div>
          <div>• Use ${'{var}'} placeholders from workflow context.</div>
          <div>• Numeric results are returned as numbers.</div>
        </div>
      </div>
    </div>
  );
};

export default ExpressionEditor;

