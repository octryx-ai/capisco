import React from 'react';

const AggregatorEditor = ({ node, onChange }) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const aggs = Array.isArray(cfg.aggregations) ? cfg.aggregations : [];

  const setGroupByCsv = (v) => {
    const gb = v.split(',').map(s=>s.trim()).filter(Boolean);
    onChange({ configuration: { ...cfg, groupBy: gb } });
  };
  const addAgg = () => {
    const next = [...aggs, { type: 'sum', field: '', as: '' }];
    onChange({ configuration: { ...cfg, aggregations: next } });
  };
  const removeAgg = (idx) => {
    const next = aggs.filter((_,i)=>i!==idx);
    onChange({ configuration: { ...cfg, aggregations: next } });
  };
  const setAggField = (idx, field, value) => {
    const next = aggs.map((a,i)=> i===idx? { ...a, [field]: value }: a);
    onChange({ configuration: { ...cfg, aggregations: next } });
  };

  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Aggregator Editor</h3>
      <div className="space-y-4 max-w-3xl">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Group By (comma separated)</label>
          <input
            type="text"
            value={(cfg.groupBy || []).join(',')}
            onChange={(e)=> setGroupByCsv(e.target.value)}
            className="input w-full"
            placeholder="field1, field2"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="font-medium">Aggregations</div>
            <button onClick={addAgg} className="btn-secondary btn-sm">Add</button>
          </div>
          <div className="space-y-2">
            {aggs.length === 0 && (
              <div className="text-sm text-gray-500 dark:text-gray-400">No aggregations</div>
            )}
            {aggs.map((a, idx) => (
              <div key={idx} className="grid grid-cols-3 gap-2 items-center">
                <select
                  value={a.type || 'sum'}
                  onChange={(e)=> setAggField(idx, 'type', e.target.value)}
                  className="input input-sm"
                >
                  <option value="sum">sum</option>
                  <option value="avg">avg</option>
                  <option value="count">count</option>
                  <option value="min">min</option>
                  <option value="max">max</option>
                </select>
                <input
                  type="text"
                  value={a.field || ''}
                  onChange={(e)=> setAggField(idx, 'field', e.target.value)}
                  placeholder="field"
                  className="input input-sm"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={a.as || ''}
                    onChange={(e)=> setAggField(idx, 'as', e.target.value)}
                    placeholder="as"
                    className="input input-sm"
                  />
                  <button onClick={()=>removeAgg(idx)} className="btn-link-danger">Remove</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AggregatorEditor;

