import React from 'react';

/** Inspector of the error handler: continue (the error is handled) or pass it on; FlowNodes.errorHandler reads "action". */
export default function ErrorHandlerNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const cfg = selectedNode.data.configuration || {};
  return (
    <>
      <div className="text-xs text-gray-600">
        {t('componentProps.workflow.node.errorHandler.intro', 'Connect a node\'s "error" output here. The error that stopped it is in handledError of this node.')}
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="eh-action">{t('componentProps.workflow.node.errorHandler.action', 'What then')}</label>
        <select id="eh-action" className="input w-full" value={cfg.action || 'continue'}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...cfg, action: e.target.value } })}>
          <option value="continue">{t('componentProps.workflow.node.errorHandler.continue', 'Handle it and go on (output "handled")')}</option>
          <option value="fail">{t('componentProps.workflow.node.errorHandler.fail', 'Pass it on (output "unhandled")')}</option>
        </select>
      </div>
    </>
  );
}
