import React, { useState, useEffect } from 'react';
import { X, Play, AlertCircle } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { useAuth } from '../../context/AuthContext';
import WorkflowService from '../../services/WorkflowService';

const WorkflowTestPanel = ({ workflowId, onClose, draftExists, onResult }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();

  const [testInput, setTestInput] = useState('{\n  "number1": 50,\n  "number2": 100\n}');
  const [testOutput, setTestOutput] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(null);
  const [executionPath, setExecutionPath] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [workflowVersion, setWorkflowVersion] = useState('published'); // 'published' or 'draft'
  const [hasDraft, setHasDraft] = useState(!!draftExists); // Use prop if provided

  const workflowService = new WorkflowService(getBackendUrl, getApiHeaders);

  // Check if the workflow has a draft version
  useEffect(() => {
    // If draftExists prop is provided, use that value
    if (draftExists !== undefined) {
      setHasDraft(!!draftExists);
      return;
    }

    const checkForDraft = async () => {
      try {
        // Fetch the workflow directly - more reliable than getWorkflowDetails
        const workflow = await workflowService.getWorkflow(workflowId);

        // Check if there's a draft version (look for draftVersion property)
        const hasDraftVersion = workflow && workflow.draftVersion !== null && workflow.draftVersion !== undefined;

        setHasDraft(hasDraftVersion);
      } catch (err) {
        console.error('Error checking for draft:', err);
        setHasDraft(false);
      }
    };

    checkForDraft();
  }, [workflowId, draftExists, workflowService]);

  /**
   * Dry run: everything that reads runs for real, everything that writes is
   * only recorded. Until now this was only possible through the API - so
   * whoever built a workflow had to let it really write once, in order to
   * sehen, ob er stimmt.
   */
  const runTest = async (dryRunMode = false) => {
    setIsRunning(true);
    setError(null);
    setTestOutput(null);
    setExecutionPath([]);

    try {
      // Parse the input JSON
      const inputData = JSON.parse(testInput);
      if (dryRunMode) inputData._dryRun = true;

      // Execute the workflow test based on selected version
      const version = workflowVersion === 'draft' ? 'draft' : 'latest';

      // Use the new version-specific test method
      const result = await workflowService.testWorkflowVersion(workflowId, version, inputData);

      // Set the test results
      if (result.error) {
        setError(result.error);
      } else {
        setTestOutput(result.output);
      }

      // Set execution path and performance metrics if available
      if (result.executionPath) {
        setExecutionPath(result.executionPath);
      }

      if (result.performance) {
        setPerformance(result.performance);
      }

      if (onResult) {
        onResult({
          executionPath: result.executionPath || [],
          output: result.output,
          performance: result.performance
        });
      }
    } catch (err) {
      // Handle JSON parsing errors
      if (err.name === 'SyntaxError') {
        setError(`Invalid JSON input: ${err.message}`);
      } else {
        setError(`Error running test: ${err.message}`);
      }
    } finally {
      setIsRunning(false);
    }
  };

  const formatJson = json => {
    try {
      return JSON.stringify(json, null, 2);
    } catch (err) {
      return String(json);
    }
  };

  return (
    <div className="w-96 border-l bg-white h-full flex flex-col">
      <div className="flex justify-between items-center px-4 py-3 border-b">
        <h3 className="font-medium">{translate('componentProps.workflow.test.title', 'Test Workflow')}</h3>
        <button onClick={onClose} className="btn-icon">
          <X size={18} />
        </button>
      </div>

      {/* Version selection */}
      <div className="px-4 py-3 border-b">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          {translate('componentProps.workflow.test.version', 'Version to Test')}
        </label>
        <div className="flex space-x-4">
          <label className="inline-flex items-center">
            <input
              type="radio"
              className="form-radio h-4 w-4 text-blue-600"
              checked={workflowVersion === 'published'}
              onChange={() => setWorkflowVersion('published')}
            />
            <span className="ml-2 text-sm text-gray-700">{translate('componentProps.workflow.test.published', 'Published')}</span>
          </label>
          <label className={`inline-flex items-center ${!hasDraft && 'opacity-50'}`}>
            <input
              type="radio"
              className="form-radio h-4 w-4 text-blue-600"
              checked={workflowVersion === 'draft'}
              onChange={() => setWorkflowVersion('draft')}
              disabled={!hasDraft}
            />
            <span className="ml-2 text-sm text-gray-700">
              {translate('componentProps.workflow.test.draft', 'Draft')}
              {!hasDraft && (
                <span className="ml-1 italic text-gray-500 dark:text-gray-400">({translate('componentProps.workflow.test.noDraft', 'Not available')})</span>
              )}
            </span>
          </label>
        </div>
      </div>

      <div className="p-4 border-b">
        <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.test.input', 'Test Input (JSON)')}</label>
        <textarea value={testInput} onChange={e => setTestInput(e.target.value)} className="input w-full h-32 font-mono" />
      </div>

      <div className="flex justify-center gap-2 py-3 border-b">
        {/* The dry run comes FIRST: it is the path on which you break
            nothing, and should therefore be the obvious one. */}
        <button
          onClick={() => runTest(true)}
          disabled={isRunning || (workflowVersion === 'draft' && !hasDraft)}
          className="btn-secondary"
          title={translate('componentProps.workflow.test.dryRunHint', 'Reads run for real, writes are only recorded - nothing is changed')}
        >
          <Play size={16} className="mr-2" />
          {translate('componentProps.workflow.test.dryRun', 'Dry run')}
        </button>
        <button onClick={() => runTest(false)} disabled={isRunning || (workflowVersion === 'draft' && !hasDraft)} className="btn-primary">
          <Play size={16} className="mr-2" />
          {isRunning
            ? translate('componentProps.workflow.test.running', 'Running Test...')
            : translate('componentProps.workflow.test.run', 'Test {{version}} version', {
                version:
                  workflowVersion === 'draft'
                    ? translate('componentProps.workflow.test.version.draft', 'draft')
                    : translate('componentProps.workflow.test.version.published', 'published')
              })}
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        {/* Test Output */}
        <div className="p-4 border-b">
          <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.test.output', 'Test Output')}</label>
          <div className="bg-gray-50 border rounded-md p-3">
            {testOutput !== null ? (
              <pre className="text-xs font-mono text-gray-800 whitespace-pre-wrap">{formatJson(testOutput)}</pre>
            ) : (
              <div className="text-gray-500 text-sm italic text-center py-4">{translate('componentProps.workflow.test.noOutput', 'No output yet')}</div>
            )}
          </div>
        </div>

        {/* Performance Metrics */}
        {performance && (
          <div className="p-4 border-b">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {translate('componentProps.workflow.test.performance', 'Performance Metrics')}
            </label>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-gray-50 border rounded-md p-3 text-center">
                <div className="text-xs text-gray-500 dark:text-gray-400">{translate('componentProps.workflow.test.totalTime', 'Total Time')}</div>
                <div className="font-semibold">{performance.totalTime || 'N/A'}</div>
              </div>
              <div className="bg-gray-50 border rounded-md p-3 text-center">
                <div className="text-xs text-gray-500 dark:text-gray-400">{translate('componentProps.workflow.test.nodesExecuted', 'Nodes Executed')}</div>
                <div className="font-semibold">{performance.nodesExecuted || '0'}</div>
              </div>
              <div className="bg-gray-50 border rounded-md p-3 text-center">
                <div className="text-xs text-gray-500 dark:text-gray-400">{translate('componentProps.workflow.test.avgNodeTime', 'Avg. Node Time')}</div>
                <div className="font-semibold">{performance.avgNodeTime || 'N/A'}</div>
              </div>
            </div>
          </div>
        )}

        {/* Execution Path */}
        <div className="p-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.test.executionPath', 'Execution Path')}</label>
          {error ? (
            <div className="bg-red-50 border border-red-200 rounded-md p-3 flex items-start">
              <AlertCircle size={16} className="text-red-500 mr-2 mt-1" />
              <div className="text-xs text-red-700">
                <div className="font-semibold">{translate('componentProps.workflow.test.error', 'Error')}:</div>
                <div className="whitespace-pre-wrap">{error}</div>
              </div>
            </div>
          ) : executionPath.length > 0 ? (
            <div className="bg-gray-50 dark:bg-gray-900 border rounded-md p-3">
              <ul className="text-xs space-y-2">
                {executionPath
                  .filter(step => step.status !== 'running')
                  .map((step, index) => {
                    const isError = step.status === 'error' || step.error;
                    return (
                      <li
                        key={index}
                        className={`py-1.5 px-2 rounded border ${
                          isError ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isError ? 'text-red-600' : 'text-green-600'}`}>{isError ? '✗' : '✓'}</span>
                          <span className="font-medium">
                            {index + 1}. {step.nodeType}
                          </span>
                          <span className="text-gray-500">({step.nodeId})</span>
                          {step.nextHandles && step.nextHandles.length > 0 && (
                            <span className="ml-auto bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[11px] font-medium">
                              → {step.nextHandles.join(', ')}
                            </span>
                          )}
                        </div>
                        {step.message && <div className="text-gray-500 dark:text-gray-400 mt-1 ml-4">{step.message}</div>}
                        {step.output !== undefined && step.output !== null && (
                          <details className="mt-1 ml-4">
                            <summary className="cursor-pointer text-blue-600 hover:text-blue-800 select-none">
                              {translate('componentProps.workflow.test.stepResult', 'Step result')}
                            </summary>
                            <pre
                              className="mt-1 bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded p-2 overflow-auto max-h-48
                              text-[11px] text-gray-800 dark:text-gray-200"
                            >
                              {JSON.stringify(step.output, null, 2)}
                            </pre>
                          </details>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ) : (
            <div className="text-gray-500 text-sm italic text-center py-4 bg-gray-50 border rounded-md">
              {translate('componentProps.workflow.test.noExecution', 'Run the test to see execution path')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkflowTestPanel;
