import React, { useState, useEffect, useId, useRef, useMemo } from 'react';
import AceEditor from "react-ace";
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { Play } from 'lucide-react';
import axios from 'axios';

// Import Ace editor configuration
import '../../utils/aceConfig';
import { PageHeader, Segmented } from '../ui/Layout';
import { CxBadge, CxCard, CxEmpty } from '../ui/CxTable';
import { CxField, CxFieldGrid } from '../ui/CxDialog';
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
  const inputId = useId();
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

  const renderDynamicForm = () => {
    if (detectedVariables.length === 0) {
      return <CxEmpty>{translate('componentProps.script.editor.noInputVarsDetected', 'No input variables detected in script.')}</CxEmpty>;
    }

    return (
      <CxFieldGrid>
        {detectedVariables.map((varName, index) => {
          const varType = guessVariableType(varName);
          const fieldId = `${inputId}-${index}`;
          return (
            <CxField key={varName} label={varName} htmlFor={fieldId} help={varType}>
              {varType === 'boolean' ? (
                <select id={fieldId} className="cx-dlg-input"
                  value={String(formValues[varName] ?? false)}
                  onChange={e => handleFormValueChange(varName, e.target.value === 'true')}>
                  <option value="false">false</option>
                  <option value="true">true</option>
                </select>
              ) : (
                <input id={fieldId} className="cx-dlg-input"
                  type={varType === 'number' || varType === 'date' ? varType : 'text'}
                  value={formValues[varName] ?? ''}
                  onChange={e => handleFormValueChange(varName, e.target.value)} />
              )}
            </CxField>
          );
        })}
      </CxFieldGrid>
    );
  };

  const sandboxTone = connectionStatus === 'connected'
    ? 'ok'
    : connectionStatus === 'error'
      ? 'danger'
      : 'idle';

  const sandboxLabel = connectionStatus === 'connected'
    ? 'Sandbox ready'
    : connectionStatus === 'error'
      ? 'Sandbox offline'
      : 'Connecting...';

  const inputLabel = translate('componentProps.script.editor.inputData', 'Input Data');

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="JavaScript (Server Sandbox)"
        description={translate('componentProps.script.backend.clickExecute', 'Click "Run" to execute this script in the server sandbox.')}
        meta={<CxBadge tone={sandboxTone}>{sandboxLabel}</CxBadge>}>
        {!readOnly && (
          <>
            {scriptId && (
              <Segmented ariaLabel="Execution version" value={useDraftVersion ? 'draft' : 'active'}
                options={[{ value: 'active', label: 'Active' }, { value: 'draft', label: 'Draft' }]}
                onChange={version => setUseDraftVersion(version === 'draft')} />
            )}
            <button type="button" className="cx-btn cx-btn--primary" onClick={handleExecuteScript}
              disabled={isExecuting || connectionStatus !== 'connected'}>
              <Play size={14} aria-hidden="true" />
              {isExecuting
                ? translate('componentProps.script.editor.executing', 'Executing...')
                : scriptId && useDraftVersion
                  ? translate('componentProps.script.backend.executeDraft', 'Run Draft')
                  : translate('componentProps.script.backend.execute', 'Run')}
            </button>
          </>
        )}
      </PageHeader>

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

      {!readOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 shrink-0">
          <CxCard title={inputLabel} actions={
            <Segmented ariaLabel={inputLabel} value={inputMode} onChange={setInputMode}
              options={[
                { value: 'form', label: translate('componentProps.script.editor.formMode', 'Form') },
                { value: 'json', label: translate('componentProps.script.editor.jsonMode', 'JSON') }
              ]} />
          }>
            <div className="min-h-[190px] max-h-[240px] overflow-auto">
              {inputMode === 'form' ? renderDynamicForm() : (
                <CxField>
                  <textarea aria-label={inputLabel} value={testInput} onChange={e => setTestInput(e.target.value)}
                    className="cx-dlg-input cx-dlg-input--mono" rows={7} placeholder="{}" />
                </CxField>
              )}
            </div>
          </CxCard>
          <CxCard title={translate('componentProps.script.editor.testOutput', 'Test Output')} actions={testResults && (
            <>
              <CxBadge tone={testResults.success ? 'ok' : 'danger'}>{testResults.success ? 'Succeeded' : 'Failed'}</CxBadge>
              {testResults.output?._scriptVersion && <code>v{testResults.output._scriptVersion}</code>}
            </>
          )}>
            <div className="min-h-[190px] max-h-[240px] overflow-auto">
              {testResults ? (
                <pre className="whitespace-pre-wrap break-words text-xs">
                  {testResults.success ? JSON.stringify(testResults.output, null, 2) : `Error: ${testResults.error}`}
                </pre>
              ) : (
                <CxEmpty>{translate('componentProps.script.editor.noOutput', 'No results yet')}</CxEmpty>
              )}
            </div>
          </CxCard>
        </div>
      )}
    </div>
  );
};

export default ScriptBackendExecution;
