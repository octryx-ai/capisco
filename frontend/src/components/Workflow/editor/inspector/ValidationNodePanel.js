import React from 'react';

export default function ValidationNodePanel({ ctx }) {
  const { selectedNode, setActiveTab, translate } = ctx;
  return (
    <>
      <div className="text-xs text-gray-600 mb-2">
        {translate('componentProps.workflow.validation.editorHint', 'Configure validation in the editor.', 'translation')}
      </div>
      <button
        onClick={() => setActiveTab(`validation:${selectedNode.id}`)}
        className="btn-primary btn-sm"
      >
        {translate('openEditor', 'Open Editor')}
      </button>
    </>
  );
}
