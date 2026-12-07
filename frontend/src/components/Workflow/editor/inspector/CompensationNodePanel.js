import React from 'react';
import NestedNodeSettings, { defaultsOf } from './NestedNodeSettings';

/** Cleanup: which step runs when the workflow ends (also after a failure), with that step's own settings. */
export default function CompensationNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const cfg = selectedNode.data?.configuration || {};
  const type = cfg.nodeType || 'keyValueNode';
  const set = patch => handleNodeChange(selectedNode.id, { configuration: { ...cfg, ...patch } });
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t('componentProps.workflow.node.compensation.intro', 'Registers a cleanup step. It runs when the workflow ends - also after a failure - in reverse order of registration.')}
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="comp-type">{t('componentProps.workflow.node.compensation.type', 'Cleanup step')} *</label>
        <select id="comp-type" className="input w-full" value={type}
          onChange={e => set({ nodeType: e.target.value, configuration: defaultsOf(e.target.value) })}>
          <option value="keyValueNode">{t('componentProps.workflow.node.compensation.kv', 'Key-Value')}</option>
          <option value="dataQueryNode">{t('componentProps.workflow.node.compensation.sql', 'SQL')}</option>
          <option value="queueNode">{t('componentProps.workflow.node.compensation.queue', 'Queue message')}</option>
          <option value="httpRequestNode">{t('componentProps.workflow.node.compensation.http', 'HTTP request')}</option>
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="comp-label">{t('componentProps.workflow.node.compensation.shownAs', 'Shown in the run as')}</label>
        <input id="comp-label" type="text" className="input w-full" placeholder="Release lock"
          value={cfg.label || ''} onChange={e => set({ label: e.target.value })} />
      </div>
      <NestedNodeSettings ctx={ctx} type={type} configuration={cfg.configuration}
        onChange={configuration => set({ configuration })} />
    </div>
  );
}
