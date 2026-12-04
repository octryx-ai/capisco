import React from 'react';

export default function AuditNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  return (
    <>
      <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded p-2">
        {t('app.workflow.auditHint', {
          defaultValue:
            'Records WHO changed WHAT on WHICH object. If the record cannot be written the run stops - a change without evidence would be worse than no change at all.'
        })}
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.action', { defaultValue: 'Action' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.action ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, action: e.target.value }
            })
          }
          placeholder={t('app.workflow.actionPlaceholder', { defaultValue: 'e.g. ORDER_UPDATED' })}
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.nameHint', { defaultValue: 'Short and stable - it is what you search for later.' })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.entityType', { defaultValue: 'Object type' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.entityType ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, entityType: e.target.value }
            })
          }
          placeholder={t('app.workflow.entityTypePlaceholder', { defaultValue: 'e.g. DOCUMENT_EVENT' })}
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.entity', { defaultValue: 'Object' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.entityId ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, entityId: e.target.value }
            })
          }
          placeholder="${step.data.0.id}"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.subjectHint', { defaultValue: 'Which object is affected - usually a placeholder from an earlier step.' })}
        </p>
      </div>
    </>
  );
}
