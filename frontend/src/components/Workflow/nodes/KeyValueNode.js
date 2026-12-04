import React, { memo, useEffect, useMemo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import { ChevronDown, ChevronUp, X, Box } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { useAuth } from '../../../context/AuthContext';
import axios from 'axios';
import { asText, matchingOperation, isKeyValueSource, sourceKindFor, availableOperationsFor, datasourceChange } from './keyValueModel';
import KeyValueSummary from './KeyValueSummary';
import KeyValueDetails from './KeyValueDetails';

const KeyValueNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [datasources, setDatasources] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [testResult, setTestResult] = useState(null);
  // What the node switched over by itself, so the adjustment is not silent.
  const [hint, setHint] = useState(null);
  const reactFlowInstance = useReactFlow();

  const config = data.configuration || {};
  const selectedDataSourceId = config.dataSourceId || null;
  const selectedDataSourceName = config.dataSourceName || '';

  const mode = String(config.mode || '').toLowerCase() === 'write' ? 'write' : 'read';
  const writes = mode === 'write';
  const operationName = asText(config.operation);
  const table = asText(config.table);
  const keyName = asText(config.key);
  // When writing, the key sits in the item, so the item names the targeted record.
  const showKey = keyName || asText(config.item);
  const outputVar = asText(config.outputVar);

  const loadDatasources = async () => {
    try {
      setIsLoading(true);
      const resp = await axios.get(`${getBackendUrl()}/api/datasources`, { headers: getApiHeaders() });
      setDatasources((resp.data || []).filter(isKeyValueSource));
    } catch (e) {
      console.error('Failed to load datasources', e);
    } finally {
      setIsLoading(false);
    }
  };

  // Loads even while collapsed, so the node names its configured data source instead of "None".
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

  const isDynamo = sourceKindFor(selectedDs, operationName) === 'DYNAMODB';

  const availableOperations = useMemo(() => availableOperationsFor(isDynamo, mode, operationName), [isDynamo, mode, operationName]);

  const kvType = selectedDs?.externalDatabaseName || config.kvType || '';
  const operation = operationName || (isDynamo ? 'GET_ITEM' : 'GET');

  const handleTest = async () => {
    setTestResult(null);
    if (!selectedDataSourceId) return;
    try {
      // The same path the workflow itself takes, so the test checks what will actually run.
      const resp = await axios.post(
        `${getBackendUrl()}/api/workflow/node-test`,
        { nodeType: 'keyValueNode', configuration: config, variables: {} },
        { headers: getApiHeaders() }
      );
      setTestResult(resp.data);
    } catch (e) {
      setTestResult({ success: false, error: e.response?.data?.error || e.message });
    }
  };

  const handleDatasourceChange = e => {
    const newId = e.target.value ? parseInt(e.target.value, 10) : null;
    const ds = datasources.find(d => d.id === newId);
    const change = datasourceChange({ newId, ds, mode, operation, isDynamo, config, translate });
    setHint(change.hint);
    updateConfig(change.patch);
  };

  const handleModeChange = e => {
    const newMode = e.target.value;
    const newOperation = matchingOperation(isDynamo, newMode, operation);
    setHint(newOperation !== operation ? `${operation} → ${newOperation}` : null);
    updateConfig({ mode: newMode, operation: newOperation });
  };

  return (
    <div
      className="bg-node-data-100 dark:bg-node-data-900/30 text-node-data-800 dark:text-node-data-200 border-2 border-node-data-500 dark:border-node-data-600
        rounded-md px-4 py-3 min-w-[240px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <Box size={16} className="mr-2 text-node-data-700 dark:text-node-data-300" />
          <div className="font-semibold text-sm">
            {data.label ||
              (writes
                ? translate('componentProps.workflow.node.keyValue.labelWrite', 'Key-Value Write')
                : translate('componentProps.workflow.node.keyValue.label', 'Key-Value Read'))}
            {operationName && <span className="ml-2 text-xs font-normal opacity-70">{operationName}</span>}
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-node-data-700 dark:text-node-data-300 hover:text-node-data-900 dark:hover:text-node-data-100"
          >
            {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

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

      <KeyValueSummary
        dataSourceLabel={selectedDataSourceName || selectedDs?.name}
        table={table}
        kvType={kvType}
        showKey={showKey}
        outputVar={outputVar}
        testResult={testResult}
        translate={translate}
      />

      {showDetails && (
        <KeyValueDetails
          hint={hint}
          datasources={datasources}
          isLoading={isLoading}
          selectedDataSourceId={selectedDataSourceId}
          mode={mode}
          operation={operation}
          availableOperations={availableOperations}
          onDatasourceChange={handleDatasourceChange}
          onModeChange={handleModeChange}
          onTest={handleTest}
          outputVar={outputVar}
          updateConfig={updateConfig}
          translate={translate}
          isDynamo={isDynamo}
          config={config}
          table={table}
          keyName={keyName}
          fieldPattern={asText(config.pattern)}
          limit={asText(config.limit)}
          value={asText(config.value)}
          ttlSeconds={asText(config.ttlSeconds)}
        />
      )}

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

export default memo(KeyValueNode);
