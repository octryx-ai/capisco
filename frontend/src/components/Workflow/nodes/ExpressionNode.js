import React, { memo, useState } from 'react';
import { Handle, Position } from 'reactflow';
import { Sigma, X, Play } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import axios from 'axios';
import { useAuth } from '../../../context/AuthContext';

const ExpressionNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const config = data.configuration || {};
  const expression = config.expression || '';
  const resultVar = config.resultVar || '';

  const updateConfig = patch => {
    data.onNodeChange && data.onNodeChange(id, { configuration: { ...config, ...patch } });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const resp = await axios.post(
        `${getBackendUrl()}/api/workflow/node-test`,
        {
          nodeType: 'expressionNode',
          configuration: { expression },
          variables: {}
        },
        { headers: getApiHeaders() }
      );
      setTestResult(resp.data);
    } catch (e) {
      setTestResult({ success: false, error: e.response?.data || e.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="bg-node-data-100 dark:bg-node-data-900/30 text-node-data-800 dark:text-node-data-200 border-2 border-node-data-500 dark:border-node-data-600
        rounded-md px-4 py-3 min-w-[220px] relative"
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
          <Sigma size={16} className="mr-2 text-node-data-700 dark:text-node-data-300" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.expression.label', 'Expression')}</div>
        </div>
        {showDeleteButton && (
          <button
            onClick={() => data.onDelete && data.onDelete(id)}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="mt-2 text-xs space-y-2">
        <div>
          <div className="font-medium">{translate('componentProps.workflow.node.expression.expr', 'Expression')}</div>
          <input
            className="input input-sm w-full dark:bg-node-data-950"
            value={expression}
            onChange={e => updateConfig({ expression: e.target.value })}
            placeholder={translate('componentProps.workflow.node.expression.expr.ph', 'e.g. ${a} + 5')}
          />
        </div>
        <div>
          <div className="font-medium">{translate('componentProps.workflow.node.expression.result', 'Result Variable')}</div>
          <input
            className="input input-sm w-full dark:bg-node-data-950"
            value={resultVar}
            onChange={e => updateConfig({ resultVar: e.target.value })}
            placeholder={translate('componentProps.workflow.node.expression.result.ph', 'resultVar')}
          />
        </div>
        <div className="flex justify-end">
          <button onClick={handleTest} disabled={!expression || testing} className="btn-primary btn-sm">
            <Play size={12} className="mr-1" />
            {testing ? translate('testing', 'Testing...') : translate('test', 'Test')}
          </button>
        </div>
        {testResult && (
          <div className={`mt-1 ${testResult.success ? 'text-green-700' : 'text-red-700'}`}>
            {testResult.success ? `Result: ${testResult.result}` : `Error: ${testResult.error}`}
          </div>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />
    </div>
  );
};

export default memo(ExpressionNode);
