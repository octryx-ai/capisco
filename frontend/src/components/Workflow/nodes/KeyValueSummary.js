import React from 'react';
import { Key, Table2 } from 'lucide-react';

/** The always visible lines of the key-value node: source, table, type, key, output and test outcome. */
const KeyValueSummary = ({ dataSourceLabel, table, kvType, showKey, outputVar, testResult, translate }) => (
  <div className="mt-2 text-xs space-y-1">
    <div className="flex items-center justify-between">
      <span className="font-medium">{translate('componentProps.workflow.node.keyValue.datasource', 'Datasource')}:</span>
      <span className="bg-node-data-50 dark:bg-node-data-800/50 px-2 py-0.5 rounded text-node-data-800 dark:text-node-data-200">
        {dataSourceLabel || translate('componentProps.workflow.node.keyValue.none', 'None')}
      </span>
    </div>
    {/* The table being worked on is the first question when reading the diagram. */}
    {table && (
      <div className="flex items-center justify-between">
        <span className="font-medium flex items-center">
          <Table2 size={12} className="mr-1 text-node-data-700 dark:text-node-data-300" />
          {translate('componentProps.workflow.node.keyValue.table', 'Table')}:
        </span>
        <span className="font-mono text-node-data-700 dark:text-node-data-300 truncate max-w-[150px]" title={table}>
          {table}
        </span>
      </div>
    )}
    {kvType && (
      <div className="flex items-center justify-between">
        <span className="font-medium">{translate('componentProps.workflow.node.keyValue.type', 'Type')}:</span>
        <span className="font-mono text-node-data-700 dark:text-node-data-300">{kvType}</span>
      </div>
    )}
    {showKey && (
      <div className="flex items-start">
        <Key size={12} className="mr-1 mt-0.5 text-node-data-700 dark:text-node-data-300 shrink-0" />
        <span className="font-mono truncate" title={showKey}>{showKey}</span>
      </div>
    )}
    {outputVar && (
      <div className="flex items-center justify-between">
        <span className="font-medium">{translate('componentProps.workflow.node.keyValue.outputVar', 'Output Var')}:</span>
        <span className="font-mono text-node-data-700 dark:text-node-data-300">{outputVar}</span>
      </div>
    )}
    {testResult && (
      <div className={`mt-1 text-xs ${testResult.success ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
        {testResult.success
          ? `${translate('ok', 'OK')}${testResult.found === false ? ' - ' + translate('componentProps.workflow.node.keyValue.notFound', 'no entry') : ''}`
          : (typeof testResult.error === 'string' ? testResult.error : 'Failed')}
      </div>
    )}
  </div>
);

export default KeyValueSummary;
