import React, { useState, useEffect, useRef, useMemo } from 'react';
import AceEditor from "react-ace";
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { Code, FileJson, Play, Terminal } from 'lucide-react';
import axios from 'axios';

// Import Ace editor configuration
import '../../utils/aceConfig';
import { Status } from '../ui';
import {
  aceMode, defaultInputValue, defaultScript, detectInputVariables, executeScriptOnBackend, formValuesToInput,
  guessVariableType
} from './scriptExecution';

/**
 * Script editor component that executes scripts exclusively on the backend
 */
const ScriptBackendExecution = ({ 
  value, 
  onChange, 
  onExecute,
  language = 'javascript',
  readOnly = false,
  height = '400px',
  width = '100%',
  theme = 'monokai',
  editorOptions = {},
  getBackendUrl = null,
  getApiHeaders = null,
  scriptId = null,
  // Add default prop for preferDraft
  preferDraft = true
}) => {
  const { translate } = useDynamicTranslation('componentScript');
  const [editorValue, setEditorValue] = useState(value || defaultScript(language));
  const [testInput, setTestInput] = useState('{}');
  const [testResults, setTestResults] = useState(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [inputMode, setInputMode] = useState('form');
  const [formValues, setFormValues] = useState({});
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [useDraftVersion, setUseDraftVersion] = useState(preferDraft);
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncTheme = () => setIsDark(document.documentElement.classList.contains('dark'));
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setUseDraftVersion(preferDraft);
  }, [preferDraft]);
  
  // Track previous value to prevent unnecessary updates
  const previousValueRef = useRef(value);
  
  useEffect(() => {
    if (value !== previousValueRef.current) {
      setEditorValue(value);
      previousValueRef.current = value;
    }
  }, [value]);
  
  // Test backend connection on component mount
  useEffect(() => {
    const testConnection = async () => {
      if (!getBackendUrl || !getApiHeaders) {
        setConnectionStatus('missing-config');
        return;
      }
      
      try {
        const backendUrl = getBackendUrl();
        const headers = getApiHeaders();
        
        if (!backendUrl) {
          setConnectionStatus('no-url');
          return;
        }
        
        // Make a simple request to verify connection
        setConnectionStatus('testing');
        const url = `${backendUrl}/api/scripts/execute`;
        const testData = {
          script: "output = { status: 'ok' };",
          input: {},
          language: "javascript"
        };
        
        await axios.post(url, testData, { headers });
        setConnectionStatus('connected');
      } catch (error) {
        console.error("Backend connection check failed:", error);
        setConnectionStatus('error');
      }
    };
    
    testConnection();
  }, [getBackendUrl, getApiHeaders]);
  
  // Detect input variables when script changes
  const detectedVariables = useMemo(() => {
    return detectInputVariables(editorValue);
  }, [editorValue]);
  
  // Initialize form values when variables change
  useEffect(() => {
    const newFormValues = {};
    detectedVariables.forEach(varName => {
      // Keep existing values if they exist
      newFormValues[varName] = Object.prototype.hasOwnProperty.call(formValues, varName)
        ? formValues[varName]
        : defaultInputValue(varName);
    });
    setFormValues(newFormValues);
  }, [detectedVariables]);

  const handleEditorChange = (newValue) => {
    setEditorValue(newValue);
    if (onChange) {
      onChange(newValue);
    }
  };

  const handleFormValueChange = (varName, value) => {
    setFormValues({
      ...formValues,
      [varName]: value
    });
  };
  
  /**
   * Execute the script on the backend server only
   */
  const handleExecuteScript = async () => {
    setIsExecuting(true);
    
    try {
      // Get input data based on current mode
      const inputData = inputMode === 'json' ? JSON.parse(testInput) : formValuesToInput(formValues);
      
      // Execute script via backend API
      const result = await executeScriptOnBackend(
        scriptId,
        editorValue, 
        inputData, 
        language, 
        getBackendUrl, 
        getApiHeaders,
        useDraftVersion // Pass the draft version flag
      );
      
      setTestResults(result);
      
      // Call the onExecute callback if provided
      if (onExecute) {
        onExecute(result);
      }
    } catch (error) {
      console.error("❌ Script execution error:", error);
      setTestResults({
        success: false,
        error: `Execution failed: ${error.message}`,
        output: {
          _executedOn: 'execution-error',
          error: error.message
        }
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const resolvedAceTheme = theme && theme !== 'monokai'
    ? theme
    : (isDark ? 'monokai' : 'tomorrow');

  // Render the dynamic form
  const renderDynamicForm = () => {
    if (detectedVariables.length === 0) {
      return (
        <div className="py-6 text-center text-gray-500 dark:text-gray-400 flex flex-col items-center justify-center">
          <Code size={18} className="text-gray-400 mb-2" />
          <p className="text-xs font-medium text-gray-700 dark:text-gray-300">
            {translate('componentProps.script.editor.noInputVarsDetected', 'No input variables detected in script.')}
          </p>
          <p className="text-xs mt-1 text-gray-500 dark:text-gray-400 max-w-xs">
            {translate('componentProps.script.editor.inputVarExample', 'Example: Use "input.myVariable" in your script to create a form field.')}
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {detectedVariables.map((varName) => {
          const varType = guessVariableType(varName);

          return (
            <div key={varName} className="flex flex-col">
              <label className="text-xs font-medium mb-1 text-gray-700 dark:text-gray-300 flex items-center justify-between gap-2">
                <span className="font-mono truncate">{varName}</span>
                <span className="text-[11px] font-mono text-gray-400 dark:text-gray-500 shrink-0">
                  {varType}
                </span>
              </label>

              {varType === 'boolean' ? (
                <select
                  value={String(formValues[varName] ?? false)}
                  onChange={(e) => handleFormValueChange(varName, e.target.value === 'true')}
                  className="input input-sm w-full"
                >
                  <option value="false">false</option>
                  <option value="true">true</option>
                </select>
              ) : varType === 'number' ? (
                <input
                  type="number"
                  value={formValues[varName] ?? ''}
                  onChange={(e) => handleFormValueChange(varName, e.target.value)}
                  className="input input-sm w-full"
                />
              ) : varType === 'date' ? (
                <input
                  type="date"
                  value={formValues[varName] ?? ''}
                  onChange={(e) => handleFormValueChange(varName, e.target.value)}
                  className="input input-sm w-full"
                />
              ) : (
                <input
                  type="text"
                  value={formValues[varName] ?? ''}
                  onChange={(e) => handleFormValueChange(varName, e.target.value)}
                  className="input input-sm w-full"
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const sandboxTone = connectionStatus === 'connected'
    ? 'ok'
    : connectionStatus === 'error'
      ? 'error'
      : 'idle';

  const sandboxLabel = connectionStatus === 'connected'
    ? 'Sandbox ready'
    : connectionStatus === 'error'
      ? 'Sandbox offline'
      : 'Connecting...';

  return (
    <div className="flex flex-col h-full">
      {/* Compact IDE Toolbar */}
      <div
        className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
      >
        <div className="flex items-center gap-3 text-xs">
          <Status tone={sandboxTone}>{sandboxLabel}</Status>
          <span className="h-3 w-px" style={{ background: 'var(--apb-border)' }} aria-hidden="true" />
          <span className="font-mono text-gray-600 dark:text-gray-400">JavaScript (Server Sandbox)</span>
          {scriptId && (
            <>
              <span className="h-3 w-px" style={{ background: 'var(--apb-border)' }} aria-hidden="true" />
              <span className="font-mono tabular-nums text-gray-500 dark:text-gray-400">ID #{scriptId}</span>
            </>
          )}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            {scriptId && (
              <div
                className="inline-flex rounded border p-0.5 text-xs"
                style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
                role="group"
                aria-label="Execution version"
              >
                <button
                  type="button"
                  onClick={() => setUseDraftVersion(false)}
                  className={`px-2 py-0.5 rounded-sm transition-colors ${
                    !useDraftVersion
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => setUseDraftVersion(true)}
                  className={`px-2 py-0.5 rounded-sm transition-colors ${
                    useDraftVersion
                      ? 'bg-amber-600 text-white font-medium'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  Draft
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExecuteScript}
              disabled={isExecuting || connectionStatus !== 'connected'}
              className="btn-primary btn-sm disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 mr-1.5" />
              {isExecuting
                ? translate('componentProps.script.editor.executing', 'Executing...')
                : scriptId && useDraftVersion
                  ? translate('componentProps.script.backend.executeDraft', 'Run Draft')
                  : translate('componentProps.script.backend.execute', 'Run')}
            </button>
          </div>
        )}
      </div>

      {/* Code Editor Canvas */}
      <div className="flex-1 min-h-0">
        <AceEditor
          mode={aceMode(language)}
          theme={resolvedAceTheme}
          value={editorValue}
          onChange={handleEditorChange}
          name="script-editor"
          width={width}
          height={height}
          readOnly={readOnly}
          fontSize={13}
          showPrintMargin={false}
          showGutter={true}
          highlightActiveLine={true}
          setOptions={{
            enableBasicAutocompletion: true,
            enableLiveAutocompletion: true,
            enableSnippets: true,
            showLineNumbers: true,
            tabSize: 2,
            useWorker: false,
            ...editorOptions
          }}
        />
      </div>

      {/* Bottom Test Workbench: Input + Console Output */}
      {!readOnly && (
        <div
          className="border-t grid grid-cols-1 lg:grid-cols-2 shrink-0"
          style={{ borderColor: 'var(--apb-border)', background: 'var(--apb-surface)' }}
        >
          {/* Left: Test Input */}
          <div className="flex flex-col border-b lg:border-b-0 lg:border-r" style={{ borderColor: 'var(--apb-border)' }}>
            <div
              className="px-4 py-2 border-b flex items-center justify-between gap-2"
              style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
            >
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                {translate('componentProps.script.editor.inputData', 'Input Data')}
              </span>
              <div
                className="inline-flex rounded border p-0.5 text-xs"
                style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
              >
                <button
                  type="button"
                  onClick={() => setInputMode('form')}
                  className={`px-2 py-0.5 rounded-sm inline-flex items-center gap-1 transition-colors ${
                    inputMode === 'form'
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  <Code size={12} />
                  {translate('componentProps.script.editor.formMode', 'Form')}
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('json')}
                  className={`px-2 py-0.5 rounded-sm inline-flex items-center gap-1 transition-colors ${
                    inputMode === 'json'
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  <FileJson size={12} />
                  {translate('componentProps.script.editor.jsonMode', 'JSON')}
                </button>
              </div>
            </div>

            <div className="p-3 min-h-[190px] max-h-[240px] overflow-auto">
              {inputMode === 'form' ? (
                renderDynamicForm()
              ) : (
                <textarea
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  className="input w-full h-40 font-mono text-xs"
                  placeholder="{}"
                />
              )}
            </div>
          </div>

          {/* Right: Execution Output Console */}
          <div className="flex flex-col">
            <div
              className="px-4 py-2 border-b flex items-center justify-between gap-2"
              style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
            >
              <div className="flex items-center gap-2">
                <Terminal size={13} className="text-gray-500 dark:text-gray-400" />
                <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  {translate('componentProps.script.editor.testOutput', 'Test Output')}
                </span>
              </div>
              {testResults && (
                <div className="flex items-center gap-2 text-xs">
                  <Status tone={testResults.success ? 'ok' : 'error'}>
                    {testResults.success ? 'Succeeded' : 'Failed'}
                  </Status>
                  {testResults.output?._scriptVersion && (
                    <span className="font-mono text-gray-500 dark:text-gray-400">
                      v{testResults.output._scriptVersion}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div
              className="p-3 min-h-[190px] max-h-[240px] overflow-auto font-mono text-xs"
              style={{ background: 'var(--apb-surface-sunken)' }}
            >
              {testResults ? (
                <pre
                  className={`whitespace-pre-wrap break-words ${
                    testResults.success
                      ? 'text-gray-800 dark:text-gray-200'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {testResults.success
                    ? JSON.stringify(testResults.output, null, 2)
                    : `Error: ${testResults.error}`}
                </pre>
              ) : (
                <div className="h-full min-h-[160px] flex items-center justify-center text-gray-500 dark:text-gray-400 font-sans text-xs">
                  {translate('componentProps.script.backend.clickExecute', 'Click "Run" to execute this script in the server sandbox.')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScriptBackendExecution;
