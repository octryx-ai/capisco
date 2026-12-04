import React from 'react';
import { Play, Info } from 'lucide-react';
import KeyValueOperationFields from './KeyValueOperationFields';

/** The expanded editor of the key-value node: source, mode, operation fields, test and output variable. */
const KeyValueDetails = ({
  hint,
  datasources,
  isLoading,
  selectedDataSourceId,
  mode,
  operation,
  availableOperations,
  onDatasourceChange,
  onModeChange,
  onTest,
  outputVar,
  updateConfig,
  translate,
  ...fieldProps
}) => (
  <div className="mt-2 pt-2 border-t border-node-data-200 dark:border-node-data-700 text-xs space-y-2">
    {hint && (
      <div
        className="flex items-start bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded px-2 py-1 text-amber-800
        dark:text-amber-200"
      >
        <Info size={12} className="mr-1 mt-0.5 shrink-0" />
        <span>
          {translate('componentProps.workflow.node.keyValue.adjusted', 'Adjusted automatically')}: {hint}
        </span>
      </div>
    )}
    <div>
      <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.selectDs', 'Select Datasource')}</div>
      <select
        className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
        value={selectedDataSourceId || ''}
        onChange={onDatasourceChange}
      >
        <option value="">{isLoading ? translate('loading', 'Loading...') : translate('componentProps.workflow.node.keyValue.choose', 'Choose...')}</option>
        {datasources.map(ds => (
          <option key={ds.id} value={ds.id}>
            {ds.name}
            {ds.externalDatabaseName ? ` (${ds.externalDatabaseName})` : ` (${ds.sourceType})`}
          </option>
        ))}
      </select>
    </div>

    <div className="grid grid-cols-2 gap-2">
      <div>
        <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.mode', 'Mode')}</div>
        <select className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950" value={mode} onChange={onModeChange}>
          <option value="read">{translate('componentProps.workflow.node.keyValue.mode.read', 'Read')}</option>
          <option value="write">{translate('componentProps.workflow.node.keyValue.mode.write', 'Write')}</option>
        </select>
      </div>
      <div>
        <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.operation', 'Operation')}</div>
        <select
          className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
          value={operation}
          onChange={e => updateConfig({ operation: e.target.value })}
        >
          {availableOperations.map(op => (
            <option key={op} value={op}>
              {op}
            </option>
          ))}
        </select>
      </div>
    </div>

    <KeyValueOperationFields operation={operation} updateConfig={updateConfig} translate={translate} {...fieldProps} />

    <div className="flex justify-end">
      <button onClick={onTest} disabled={!selectedDataSourceId} className="btn-primary btn-sm">
        <Play size={12} className="mr-1" />
        {translate('test', 'Test')}
      </button>
    </div>

    <div>
      <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.outputVar', 'Output Variable')}</div>
      <input
        className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
        value={outputVar}
        onChange={e => updateConfig({ outputVar: e.target.value })}
        placeholder={translate('componentProps.workflow.node.keyValue.outputVar.placeholder', 'kvResult')}
      />
      <div className="text-[11px] text-node-data-700 dark:text-node-data-300 mt-1">
        {translate('componentProps.workflow.node.keyValue.outputVar.hint', 'Result will be available under this name in the workflow context.')}
      </div>
    </div>
  </div>
);

export default KeyValueDetails;
