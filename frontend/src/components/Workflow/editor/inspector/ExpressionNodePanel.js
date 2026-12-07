import React from 'react';

export default function ExpressionNodePanel({ ctx }) {
  const { exprTestResult, exprTestVarsJson, exprTesting, handleNodeChange, handleTestExpression, selectedNode, setActiveTab, setExprTestVarsJson, translate } =
    ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.node.expression.expr', 'Expression')}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.expression || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, expression: e.target.value } })}
          placeholder={translate('componentProps.workflow.node.expression.expr.ph', 'e.g. ${amount}')}
          className="input w-full font-mono"
        />
        <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-xs text-gray-600">
          <div className="font-medium mb-1">{translate('componentProps.workflow.node.expression.help.title', 'Expression Help')}</div>
          <div>{translate('componentProps.workflow.node.expression.help.vars', 'Supports ${var} interpolation from workflow context.')}</div>
          <div>{translate('componentProps.workflow.node.expression.help.numeric', 'If the result is a pure number, it is returned as numeric.')}</div>
          <div className="mt-1 text-gray-500 dark:text-gray-400">
            {translate('componentProps.workflow.node.expression.help.example', 'Example: expression = "Order_${orderId}" → Result: "Order_123"')}
          </div>
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.node.expression.keep', 'Also keep the result as (optional)')}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.resultVar || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, resultVar: e.target.value } })}
          placeholder="orderName"
          className="input w-full"
        />
        <div className="text-xs text-gray-500 mt-1">
          {translate('componentProps.workflow.node.expression.keep.help', 'The value is always this node\'s result; a name here keeps it under that variable too, e.g. for a condition.')}
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {translate('componentProps.workflow.node.expression.testvars', 'Test Variables (JSON)')}
        </label>
        <textarea
          value={exprTestVarsJson}
          onChange={e => setExprTestVarsJson(e.target.value)}
          rows={4}
          className="input input-sm w-full font-mono"
          placeholder={translate('componentProps.workflow.node.expression.testvars.ph', '{\n  "number1": 50,\n  "number2": 100\n}')}
        />
        <div className="mt-2 flex items-center justify-between">
          <div className="flex gap-2">
            <button onClick={handleTestExpression} disabled={!selectedNode.data.configuration?.expression || exprTesting} className="btn-primary btn-sm">
              {exprTesting ? translate('testing', 'Testing...') : translate('test', 'Test Expression')}
            </button>
            <button onClick={() => setActiveTab(`expr:${selectedNode.id}`)} className="btn-primary btn-sm">
              {translate('openEditor', 'Open Editor')}
            </button>
          </div>
          {exprTestResult && (
            <div className={`text-xs ${exprTestResult.success ? 'text-green-700' : 'text-red-700'}`}>
              {exprTestResult.success
                ? `${translate('result', 'Result')}: ${exprTestResult.result}`
                : `${translate('error', 'Error')}: ${exprTestResult.error}`}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
