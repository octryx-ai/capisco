import React from 'react';
import { SettingFieldsForm } from '../../../system/messaging/SettingFieldsForm';
import useWorkflowExtensionNodes from '../useWorkflowExtensionNodes';

/** Settings of an extension node, rendered from the form its type declares; values may hold ${...} run variables. */
export default function ExtensionNodePanel({ ctx }) {
  const { selectedNode, handleNodeChange, translate } = ctx;
  const definition = useWorkflowExtensionNodes().find(n => n.id === selectedNode.data?.extensionType);
  if (!definition) {
    return (
      <p className="text-sm text-gray-600">
        {translate('componentProps.workflow.extension.unknown', 'This node type is not installed here.')}{' '}
        <code>{selectedNode.data?.extensionType}</code>
      </p>
    );
  }
  const configuration = selectedNode.data?.configuration || {};
  const values = Object.fromEntries(definition.settings.map(f => [f.name, configuration[f.name] ?? '']));
  return (
    <div className="space-y-2">
      {definition.description && <p className="text-xs text-gray-600">{definition.description}</p>}
      <SettingFieldsForm
        fields={definition.settings}
        values={values}
        idPrefix={`ext-${selectedNode.id}`}
        onChange={next => handleNodeChange(selectedNode.id, { configuration: { ...configuration, ...next } })}
      />
    </div>
  );
}
