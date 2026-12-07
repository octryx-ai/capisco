import React, { useEffect, useState } from 'react';

const TYPES = ['sum', 'avg', 'count', 'min', 'max'];

/**
 * Inspector of the aggregator: which rows (inputVar), grouped by which columns, and one row per aggregation
 * (type, column, result name). Keys as AggregatorNodeService reads them.
 */
export default function AggregatorNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const cfg = selectedNode.data.configuration || {};
  const set = patch => handleNodeChange(selectedNode.id, { configuration: { ...cfg, ...patch } });
  // The column list is typed as text and stored as a list only when the field is left, so commas can be typed.
  const [groupText, setGroupText] = useState((cfg.groupBy || []).join(', '));
  useEffect(() => setGroupText((cfg.groupBy || []).join(', ')), [selectedNode.id]);
  const aggregations = Array.isArray(cfg.aggregations) ? cfg.aggregations : [];
  const setRow = (i, patch) => set({ aggregations: aggregations.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="agg-input">{t('componentProps.workflow.node.aggregator.input', 'Rows')}</label>
        <input id="agg-input" type="text" className="input w-full" placeholder="load_orders"
          value={cfg.inputVar ?? ''} onChange={e => set({ inputVar: e.target.value })} />
        <div className="text-xs text-gray-500 mt-1">{t('componentProps.workflow.node.aggregator.input.help', 'A data node or a variable with a list of rows; empty reads "data".')}</div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="agg-group">{t('componentProps.workflow.node.aggregator.groupBy', 'Group by columns (optional)')}</label>
        <input id="agg-group" type="text" className="input w-full" placeholder="region, product"
          value={groupText} onChange={e => setGroupText(e.target.value)}
          onBlur={() => set({ groupBy: groupText.split(',').map(s => s.trim()).filter(Boolean) })} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('componentProps.workflow.node.aggregator.aggregations', 'Results')}</label>
        {aggregations.map((a, i) => (
          <div key={i} className="grid gap-1 mb-1" style={{ gridTemplateColumns: '5.5rem 1fr 1fr auto' }}>
            <select aria-label={t('componentProps.workflow.node.aggregator.type', 'Function')} className="input" value={a.type || 'sum'} onChange={e => setRow(i, { type: e.target.value })}>
              {TYPES.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
            <input aria-label={t('componentProps.workflow.node.aggregator.field', 'Column')} className="input" placeholder={t('componentProps.workflow.node.aggregator.field', 'Column')} value={a.field || ''}
              onChange={e => setRow(i, { field: e.target.value })} />
            <input aria-label={t('componentProps.workflow.node.aggregator.as', 'Name of the result')} className="input" placeholder={t('componentProps.workflow.node.aggregator.as', 'Name of the result')} value={a.as || ''}
              onChange={e => setRow(i, { as: e.target.value })} />
            <button type="button" className="wf-btn wf-btn--icon" aria-label={t('componentProps.workflow.node.aggregator.remove', 'Remove')}
              onClick={() => set({ aggregations: aggregations.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button type="button" className="wf-btn" onClick={() => set({ aggregations: [...aggregations, { type: 'sum', field: '', as: '' }] })}>
          + {t('componentProps.workflow.node.aggregator.add', 'Add a result')}
        </button>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="agg-output">{t('componentProps.workflow.node.aggregator.output', 'Also keep the result as (optional)')}</label>
        <input id="agg-output" type="text" className="input w-full" placeholder="totals"
          value={cfg.outputVar ?? ''} onChange={e => set({ outputVar: e.target.value })} />
      </div>
    </>
  );
}
