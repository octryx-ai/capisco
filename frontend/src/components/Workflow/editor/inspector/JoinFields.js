import React from 'react';

/** The fields of a join, shared by its inspector panel and its editor tab; keys as JoinNodeService reads them. */
export default function JoinFields({ configuration, onChange, translate }) {
  const cfg = configuration || {};
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const input = (key, label, placeholder, help) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={`join-${key}`}>{label}</label>
      <input id={`join-${key}`} type="text" className="input w-full" placeholder={placeholder}
        value={cfg[key] ?? ''} onChange={e => onChange({ ...cfg, [key]: e.target.value })} />
      {help && <div className="text-xs text-gray-500 mt-1">{help}</div>}
    </div>
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {input('leftVar', t('componentProps.workflow.node.join.left', 'Left rows'), 'load_orders', t('componentProps.workflow.node.join.left.help', 'A data node or a variable with a list of rows, e.g. load_orders.'))}
        {input('rightVar', t('componentProps.workflow.node.join.right', 'Right rows'), 'load_customers')}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {input('leftKey', t('componentProps.workflow.node.join.leftKey', 'Left key column'), 'customer_id')}
        {input('rightKey', t('componentProps.workflow.node.join.rightKey', 'Right key column'), 'id')}
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="join-type">{t('componentProps.workflow.node.join.type', 'Join type')}</label>
        <select id="join-type" className="input w-full" value={cfg.joinType || 'INNER'} onChange={e => onChange({ ...cfg, joinType: e.target.value })}>
          <option value="INNER">{t('componentProps.workflow.node.join.type.inner', 'Only rows found on both sides')}</option>
          <option value="LEFT">{t('componentProps.workflow.node.join.type.left', 'All left rows')}</option>
          <option value="RIGHT">{t('componentProps.workflow.node.join.type.right', 'All right rows')}</option>
          <option value="FULL">{t('componentProps.workflow.node.join.type.full', 'All rows of both sides')}</option>
        </select>
      </div>
      {input('outputVar', t('componentProps.workflow.node.join.output', 'Also keep the result as (optional)'), 'orders_with_customers',
        t('componentProps.workflow.node.join.output.help', 'The rows are always in this node\'s data; a name here keeps them under that variable too.'))}
    </>
  );
}
