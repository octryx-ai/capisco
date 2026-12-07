import React from 'react';

export default function SubflowNodePanel({ ctx }) {
  const { availableWorkflows, handleNodeChange, selectedNode, setWorkflowSearch, workflowId, workflowSearch } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Select Workflow</label>
        <div className="space-y-2">
          {/* Search input */}
          <input
            type="text"
            placeholder="Search workflows..."
            value={workflowSearch}
            onChange={e => setWorkflowSearch(e.target.value)}
            className="input w-full"
          />

          {/* Workflow selection */}
          <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-md">
            {availableWorkflows
              .filter(
                workflow =>
                  workflow.name.toLowerCase().includes(workflowSearch.toLowerCase()) ||
                  workflow.description?.toLowerCase().includes(workflowSearch.toLowerCase())
              )
              .map(workflow => {
                const isCurrentWorkflow = workflow.id === parseInt(workflowId);
                const isSelected = selectedNode.data.configuration?.selectedWorkflow?.id === workflow.id;

                return (
                  <div
                    key={workflow.id}
                    onClick={() => {
                      if (!isCurrentWorkflow) {
                        handleNodeChange(selectedNode.id, {
                          configuration: {
                            ...selectedNode.data.configuration,
                            // workflowId and workflowName are what the engine runs; selectedWorkflow shows the choice.
                            workflowId: workflow.id,
                            workflowName: workflow.name,
                            selectedWorkflow: {
                              id: workflow.id,
                              name: workflow.name,
                              description: workflow.description,
                              version: workflow.currentVersion
                            }
                          }
                        });
                      }
                    }}
                    className={`p-3 cursor-pointer border-b border-gray-100 transition-colors ${
                      isCurrentWorkflow ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : isSelected ? 'bg-blue-50 border-blue-200' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="font-medium text-sm flex items-center">
                          {workflow.name}
                          {isCurrentWorkflow && <span className="ml-2 text-xs bg-gray-200 text-gray-600 px-1 py-0.5 rounded">Current</span>}
                        </div>
                        {workflow.description && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{workflow.description}</div>}
                        <div className="text-xs text-gray-500 mt-1">
                          ID: {workflow.id} • v{workflow.currentVersion || '1'}
                        </div>
                      </div>
                      {isSelected && !isCurrentWorkflow && <div className="text-blue-600 text-xs font-medium">Selected</div>}
                    </div>
                  </div>
                );
              })}

            {availableWorkflows.filter(
              workflow =>
                workflow.name.toLowerCase().includes(workflowSearch.toLowerCase()) || workflow.description?.toLowerCase().includes(workflowSearch.toLowerCase())
            ).length === 0 && <div className="p-3 text-center text-gray-500 dark:text-gray-400 text-sm">No workflows found</div>}
          </div>
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          The current workflow is grayed out and cannot be selected to prevent infinite loops.
        </div>
      </div>

      {selectedNode.data.configuration?.selectedWorkflow && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Input Mapping (JSON)</label>
          <textarea
            value={
              selectedNode.data.configuration?.inputMapping
                ? JSON.stringify(selectedNode.data.configuration.inputMapping, null, 2)
                : '{\n  "param1": "${input.value}",\n  "param2": "${context.data}"\n}'
            }
            onChange={e => {
              try {
                const inputMapping = JSON.parse(e.target.value);
                handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    inputMapping
                  }
                });
              } catch (error) {
                // Invalid JSON, keep typing
              }
            }}
            rows={4}
            className="input w-full font-mono"
          />
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Map input values to the subworkflow parameters using variables like {'${input.field}, ${context.value}'}
          </div>
        </div>
      )}

      {/* Test Subworkflow Button */}
      {selectedNode.data.configuration?.selectedWorkflow && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={() => {
              const workflow = selectedNode.data.configuration.selectedWorkflow;
              window.open(`/workflows/${workflow.id}`, '_blank');
            }}
            className="btn-primary w-full"
          >
            Open Selected Workflow
          </button>
        </div>
      )}
    </>
  );
}
