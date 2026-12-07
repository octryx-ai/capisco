import React from 'react';

/** A data source chosen by name; stores dataSourceId (and its name for display), as the data nodes read it. */
export default function DataSourceSelect({ ctx, label }) {
  const { availableDataSources = [], handleNodeChange, loadingDataSources, selectedNode, translate } = ctx;
  const cfg = selectedNode.data?.configuration || {};
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={`ds-${selectedNode.id}`}>
        {label || translate('componentProps.workflow.editor.datasource', 'Datasource')} *
      </label>
      <select id={`ds-${selectedNode.id}`} className="input w-full" value={cfg.dataSourceId ?? ''}
        onChange={e => {
          const id = e.target.value ? parseInt(e.target.value, 10) : null;
          const ds = availableDataSources.find(d => d.id === id);
          handleNodeChange(selectedNode.id, { configuration: { ...cfg, dataSourceId: id, dataSourceName: ds?.name || '' } });
        }}>
        <option value="">
          {loadingDataSources ? translate('loading', 'Loading...') : translate('componentProps.workflow.editor.choose', 'Choose...')}
        </option>
        {availableDataSources.map(ds => <option key={ds.id} value={ds.id}>{ds.name}</option>)}
        {cfg.dataSourceId != null && !availableDataSources.some(d => d.id === cfg.dataSourceId) && (
          <option value={cfg.dataSourceId}>#{cfg.dataSourceId}</option>
        )}
      </select>
    </div>
  );
}
