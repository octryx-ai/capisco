import React from 'react';

export default function ScriptNodePanel({ ctx }) {
  const { selectedNode, setIsScriptSelectModalOpen, translate } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {translate('componentProps.workflow.editor.linkedScript', 'Linked Script')}
        </label>
        <div className="flex items-center">
          <div className="flex-1">
            {selectedNode.data.linkedScriptName ? (
              <div className="border rounded-md p-2 bg-blue-50 text-sm">
                {selectedNode.data.linkedScriptName}
              </div>
            ) : (
              <div className="text-gray-500 dark:text-gray-400 text-sm italic">
                {translate('componentProps.workflow.editor.noScriptSelected', 'No script selected')}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsScriptSelectModalOpen(true)}
            className="btn-primary btn-sm ml-2"
          >
            {selectedNode.data.linkedScriptId ? 'Change' : 'Select'}
          </button>
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 px-1">
          {translate('componentProps.workflow.editor.registeredScriptDesc', 'Use an existing script from the Script Management system')}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 px-1" data-testid="script-input-help">
          {translate(
            'componentProps.workflow.editor.scriptInputHelp',
            'The script reads the run\'s variables as input, for example input.amount or input.<node id>.rows. It answers with return { ... } or by setting fields on output; each key becomes a run variable.'
          )}
        </p>
      </div>

      {/* Add information about the script language if available */}
      {selectedNode.data.language && (
        <div className="mt-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {translate('componentProps.workflow.editor.scriptLanguage', 'Script Language')}
          </label>
          <div className="border rounded-md p-2 bg-gray-50 text-sm">
            {selectedNode.data.language}
          </div>
        </div>
      )}
    </>
  );
}
