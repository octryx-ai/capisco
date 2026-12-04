import React, { memo, useEffect, useMemo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { Database, ChevronDown, ChevronUp, X, Play, Code } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { useAuth } from '../../../context/AuthContext';
import axios from 'axios';

const DataQueryNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [datasources, setDatasources] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const reactFlowInstance = useReactFlow();

  const config = data.configuration || {};
  const selectedDataSourceId = config.dataSourceId || null;
  const selectedDataSourceName = config.dataSourceName || '';
  const query = config.query || '';
  const maxRows = config.maxRows || 100;

  const loadDatasources = async () => {
    try {
      setIsLoading(true);
      const resp = await axios.get(`${getBackendUrl()}/api/datasources`, { headers: getApiHeaders() });
      const items = (resp.data || []).filter(ds => {
        if (ds.sourceType === 'EXTERNAL_DATABASE') {
          return ds.externalApiCategory === 'SQL';
        }
        return true; // include internal DATABASE
      });
      setDatasources(items);
    } catch (e) {
      console.error('Failed to load datasources', e);
    } finally {
      setIsLoading(false);
    }
  };

  // Load even without the details expanded: otherwise the node shows "None"
  // although a data source is configured - so the diagram does not show
  // what it works with.
  useEffect(() => {
    if (datasources.length === 0 && !isLoading) {
      loadDatasources();
    }
  }, [showDetails]);

  const updateConfig = patch => {
    if (data.onNodeChange) {
      data.onNodeChange(id, {
        configuration: {
          ...config,
          ...patch
        }
      });
    }
  };

  const handleDelete = event => {
    event.stopPropagation();
    if (reactFlowInstance) {
      reactFlowInstance.deleteElements({ nodes: [{ id }] });
      if (data.onDelete) data.onDelete(id);
    }
  };

  const selectedDs = useMemo(() => datasources.find(d => d.id === selectedDataSourceId), [datasources, selectedDataSourceId]);

  const supportsExecute = !!selectedDs && selectedDs.sourceType === 'EXTERNAL_DATABASE';

  const handleTest = async () => {
    setTestResult(null);
    if (!selectedDataSourceId || !query?.trim()) return;
    try {
      if (supportsExecute) {
        // The backend queries the source directly - the node's own test, reading
        const resp = await axios.post(
          `${getBackendUrl()}/api/workflow/node-test`,
          { nodeType: 'dataQueryNode', configuration: { dataSourceId: selectedDataSourceId, query, maxRows }, variables: {} },
          { headers: getApiHeaders() }
        );
        setTestResult({ ok: resp.data?.success, rowCount: resp.data?.rowCount || (Array.isArray(resp.data?.data) ? resp.data.data.length : 0) });
      } else {
        const resp = await axios.post(
          `${getBackendUrl()}/api/database-metadata/datasources/${selectedDataSourceId}/query/validate`,
          { query },
          { headers: getApiHeaders() }
        );
        setTestResult({ ok: !!resp.data?.valid });
      }
    } catch (e) {
      setTestResult({ ok: false, error: e.response?.data || e.message });
    }
  };

  return (
    <div
      className="bg-node-data-100 dark:bg-node-data-900/30 text-node-data-800 dark:text-node-data-200 border-2 border-node-data-500 dark:border-node-data-600
        rounded-md px-4 py-3 min-w-[240px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      {/* Input */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <Database size={16} className="mr-2 text-node-data-700 dark:text-node-data-300" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.dataQuery.label', 'Data Query')}</div>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-node-data-700 dark:text-node-data-300 hover:text-node-data-900 dark:hover:text-node-data-100"
          >
            {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

        {/* Delete button */}
        {showDeleteButton && (
          <button
            onClick={handleDelete}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="mt-2 text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">{translate('componentProps.workflow.node.dataQuery.datasource', 'Datasource')}:</span>
          <span className="bg-node-data-50 dark:bg-node-data-800/50 px-2 py-0.5 rounded text-node-data-800 dark:text-node-data-200">
            {selectedDataSourceName || selectedDs?.name || translate('componentProps.workflow.node.dataQuery.none', 'None')}
          </span>
        </div>
        {query && (
          <div className="flex items-start">
            <span className="font-medium mr-1">SQL:</span>
            <span className="text-node-data-700 dark:text-node-data-300 font-mono truncate" title={query}>
              {query.length > 42 ? query.substring(0, 42) + '…' : query}
            </span>
          </div>
        )}
        {testResult && (
          <div className={`mt-1 text-xs ${testResult.ok ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
            {testResult.ok
              ? typeof testResult.rowCount === 'number'
                ? `${testResult.rowCount} rows`
                : translate('valid', 'Valid')
              : testResult.error || 'Failed'}
          </div>
        )}
      </div>

      {/* Details */}
      {showDetails && (
        <div className="mt-2 pt-2 border-t border-node-data-200 dark:border-node-data-700 text-xs space-y-2">
          {/* Datasource picker */}
          <div>
            <div className="font-medium mb-1">{translate('componentProps.workflow.node.dataQuery.selectDs', 'Select Datasource')}</div>
            <select
              className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
              value={selectedDataSourceId || ''}
              onChange={e => {
                const newId = e.target.value ? parseInt(e.target.value, 10) : null;
                const ds = datasources.find(d => d.id === newId);
                updateConfig({
                  dataSourceId: newId,
                  dataSourceName: ds?.name || '',
                  sourceType: ds?.sourceType,
                  externalDatabaseName: ds?.externalDatabaseName
                });
              }}
            >
              <option value="">
                {isLoading ? translate('loading', 'Loading...') : translate('componentProps.workflow.node.dataQuery.choose', 'Choose...')}
              </option>
              {datasources.map(ds => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} {ds.sourceType === 'EXTERNAL_DATABASE' ? '(External)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Query input */}
          <div>
            <div className="font-medium mb-1 flex items-center">
              <Code size={12} className="mr-1" />
              SQL
            </div>
            <textarea
              className="input w-full h-20 dark:border-node-data-700 font-mono dark:bg-node-data-950 text-node-data-900 dark:text-node-data-100"
              value={query}
              onChange={e => updateConfig({ query: e.target.value })}
              placeholder={translate('componentProps.workflow.node.dataQuery.sql.placeholder', 'SELECT * FROM table WHERE id = ${id}')}
            />
            <div className="mt-1 text-[11px] text-node-data-700 dark:text-node-data-300">
              {translate('componentProps.workflow.node.dataQuery.vars', 'Supports ${variable} placeholders.')}
            </div>
          </div>

          {/* Options + Test */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <label className="text-xs">{translate('componentProps.workflow.node.dataQuery.maxRows', 'Max rows')}:</label>
              <input
                type="number"
                min="0"
                className="input input-sm w-20 dark:border-node-data-700 dark:bg-node-data-950"
                value={maxRows}
                onChange={e => updateConfig({ maxRows: parseInt(e.target.value || '0', 10) })}
              />
            </div>
            <button
              onClick={handleTest}
              disabled={!selectedDataSourceId || !query.trim()}
              className="btn-primary btn-sm"
              title={
                supportsExecute
                  ? translate('componentProps.workflow.node.dataQuery.test.execute', 'Execute (test)')
                  : translate('componentProps.workflow.node.dataQuery.test.validate', 'Validate (no execute)')
              }
            >
              <Play size={12} className="mr-1" />
              {supportsExecute
                ? translate('componentProps.workflow.node.dataQuery.test', 'Test Run')
                : translate('componentProps.workflow.node.dataQuery.validate', 'Validate')}
            </button>
          </div>
        </div>
      )}

      {/* Output */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />
    </div>
  );
};

export default memo(DataQueryNode);
