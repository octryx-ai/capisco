import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Eye, EyeOff, CheckCircle, AlertCircle, Info, BookOpen, Copy, RotateCcw } from 'lucide-react';
import { parseTemplateToJson, jsonToTemplateString, validateTemplateString, getExampleTemplates, formatJsonPreview } from '../../utils/responseTemplateCodec';
import { useTranslation } from 'react-i18next';

const ResponseTemplateBuilder = ({ value = '', onChange, templateType = 'success', placeholder = '', className = '', label = 'Response Template' }) => {
  const { t } = useTranslation();
  const [templateString, setTemplateString] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // Initialize template string from value ONLY ONCE
  useEffect(() => {
    if (!initialized && value) {
      if (typeof value === 'object') {
        // Convert existing JSON to template string
        setTemplateString(jsonToTemplateString(value));
      } else if (typeof value === 'string') {
        setTemplateString(value);
      }
      setInitialized(true);
    } else if (!initialized && !value) {
      // Initialize with default template if no value provided
      const defaultTemplate = `status: success
message: Operation completed
result: \${input.result}
timestamp: \${context.timestamp}`;
      setTemplateString(defaultTemplate);
      setInitialized(true);

      // Call onChange with the default template
      if (onChange) {
        const parsedJson = parseTemplateToJson(defaultTemplate);
        onChange(parsedJson);
      }
    }
  }, [value, initialized, onChange]);

  // Parse template and validate
  const { jsonObject, validation } = useMemo(() => {
    const json = parseTemplateToJson(templateString);
    const val = validateTemplateString(templateString);
    return { jsonObject: json, validation: val };
  }, [templateString]);

  // Handle template change
  const handleTemplateChange = useCallback(
    newTemplate => {
      setTemplateString(newTemplate);

      // Parse to JSON and call onChange
      const parsedJson = parseTemplateToJson(newTemplate);
      if (onChange) {
        onChange(parsedJson);
      }
    },
    [onChange]
  );

  // Get example templates
  const examples = getExampleTemplates();

  // Apply example template
  const applyExample = exampleKey => {
    const exampleTemplate = examples[exampleKey];
    handleTemplateChange(exampleTemplate);
    setShowExamples(false);
  };

  // Copy to clipboard
  const copyToClipboard = async text => {
    try {
      await navigator.clipboard.writeText(text);
      // You could add a toast notification here
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
    }
  };

  // Reset template
  const resetTemplate = () => {
    handleTemplateChange('');
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Header with label and controls */}
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-gray-700">{label}</label>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setShowExamples(!showExamples)}
            className="btn-icon"
            title={t('componentProps.workflow.responseTemplate.showExamples', { defaultValue: 'Show examples' })}
          >
            <BookOpen size={12} className="mr-1" />
            Examples
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(!showPreview)}
            className="btn-icon"
            title={
              showPreview
                ? t('componentProps.workflow.responseTemplate.hidePreview', { defaultValue: 'Hide preview' })
                : t('componentProps.workflow.responseTemplate.showPreview', { defaultValue: 'Show preview' })
            }
          >
            {showPreview ? <EyeOff size={12} /> : <Eye size={12} />}
          </button>
          {templateString && (
            <button
              type="button"
              onClick={resetTemplate}
              className="btn-icon-danger"
              title={t('componentProps.workflow.responseTemplate.clear', { defaultValue: 'Clear template' })}
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Examples dropdown */}
      {showExamples && (
        <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
          <div className="text-xs font-medium text-blue-800 mb-2">Template Examples:</div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(examples).map(([key, template]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyExample(key)}
                className="text-left p-2 bg-white border border-blue-200 rounded text-xs hover:bg-blue-50"
              >
                <div className="font-medium text-blue-800 capitalize">{key}</div>
                <div className="text-gray-600 mt-1 truncate">{template.split('\n')[0]}...</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Template input */}
      <div className="relative">
        <textarea
          value={templateString}
          onChange={e => handleTemplateChange(e.target.value)}
          placeholder={
            placeholder ||
            `Enter response fields (one per line):\n\nstatus: success\nmessage: Operation completed\nresult: \${input.result}\ntimestamp: \${context.timestamp}`
          }
          rows={6}
          className="input w-full font-mono resize-y"
        />

        {/* Validation indicators */}
        <div className="absolute top-2 right-2 flex items-center space-x-1">
          {validation.isValid ? (
            <CheckCircle size={16} className="text-green-500" title={t('componentProps.workflow.responseTemplate.valid', { defaultValue: 'Valid template' })} />
          ) : (
            <AlertCircle
              size={16}
              className="text-red-500"
              title={t('componentProps.workflow.responseTemplate.invalid', { defaultValue: 'Invalid template' })}
            />
          )}
        </div>
      </div>

      {/* Help text */}
      <div className="text-xs text-gray-500 dark:text-gray-400 bg-gray-50 p-2 rounded">
        <div className="flex items-start">
          <Info size={12} className="mr-1 mt-0.5 flex-shrink-0" />
          <div>
            <div className="font-medium">Format: key: value (one per line)</div>
            <div className="mt-1">
              Use variables like <code className="bg-gray-200 px-1 rounded">${'{input.field}'}</code>,
              <code className="bg-gray-200 px-1 rounded ml-1">${'{context.value}'}</code>, or
              <code className="bg-gray-200 px-1 rounded ml-1">${'{previousNode.result}'}</code>
            </div>
          </div>
        </div>
      </div>

      {/* Validation messages */}
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="space-y-1">
          {validation.errors.map((error, index) => (
            <div key={`error-${index}`} className="flex items-start text-xs text-red-600">
              <AlertCircle size={12} className="mr-1 mt-0.5 flex-shrink-0" />
              {error}
            </div>
          ))}
          {validation.warnings.map((warning, index) => (
            <div key={`warning-${index}`} className="flex items-start text-xs text-amber-700">
              <AlertCircle size={12} className="mr-1 mt-0.5 flex-shrink-0" />
              {warning}
            </div>
          ))}
        </div>
      )}

      {/* JSON Preview */}
      {showPreview && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-gray-700">JSON Preview:</div>
            <button
              type="button"
              onClick={() => copyToClipboard(formatJsonPreview(jsonObject))}
              className="btn-icon"
              title={t('componentProps.workflow.responseTemplate.copyJson', { defaultValue: 'Copy JSON to clipboard' })}
            >
              <Copy size={12} className="mr-1" />
              Copy
            </button>
          </div>
          <pre className="bg-gray-50 border border-gray-200 rounded p-3 text-xs font-mono overflow-x-auto max-h-40 overflow-y-auto">
            {formatJsonPreview(jsonObject)}
          </pre>
        </div>
      )}

      {/* Variable suggestions */}
      <div className="text-xs text-gray-500 dark:text-gray-400">
        <div className="font-medium mb-1">Common variables:</div>
        <div className="flex flex-wrap gap-1">
          {['${input.result}', '${input.data}', '${context.timestamp}', '${context.user}', '${previousNode.output}', '${error.message}'].map(variable => (
            <button
              key={variable}
              type="button"
              onClick={() => {
                // Simply append to the end of the current template
                const newValue = templateString + (templateString.length > 0 ? '\n' : '') + `field_name: ${variable}`;
                handleTemplateChange(newValue);
              }}
              className="btn-secondary btn-sm font-mono"
              title={t('componentProps.workflow.responseTemplate.addVariable', { defaultValue: 'Click to add variable field' })}
            >
              {variable}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ResponseTemplateBuilder;
