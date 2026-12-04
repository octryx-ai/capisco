import React, { memo, useState, useEffect, useRef } from 'react';
import { Handle, Position } from 'reactflow';
import { FileCode, ChevronDown, ChevronUp, X, Link } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import ScriptSelectionModal from '../ScriptSelectionModal';
import { useAuth } from '../../../context/AuthContext';
import ScriptService from '../../../services/ScriptService';

const ScriptNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [showDetails, setShowDetails] = useState(false);
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const [isScriptSelectModalOpen, setIsScriptSelectModalOpen] = useState(false);
  const [scriptContent, setScriptContent] = useState('');
  const [selectedScript, setSelectedScript] = useState(null);

  // Use a ref to track the script service to prevent recreating it on every render
  const scriptServiceRef = useRef(null);
  if (!scriptServiceRef.current) {
    scriptServiceRef.current = new ScriptService(getBackendUrl, getApiHeaders);
  }

  // Use a ref to track API call status to prevent duplicate calls
  const scriptLoadedRef = useRef({});

  // Effect to load linked script content when a script reference is provided
  useEffect(() => {
    // No linked script: then we show the code configured on the node itself.
    // The engine supports both, so embedded code is shown as well.
    if (!data.linkedScriptId) {
      const embedded = data.scriptContent || data.script;
      setScriptContent(embedded && String(embedded).trim() ? String(embedded) : '// No script yet - paste code below or link a script');
      return;
    }

    // Skip if we've already loaded this script
    const cacheKey = `${data.linkedScriptId}`;
    if (scriptLoadedRef.current[cacheKey]) {
      return;
    }

    // Mark this script as being loaded
    scriptLoadedRef.current[cacheKey] = true;

    // Async function to load the script
    const loadLinkedScript = async () => {
      try {
        const script = await scriptServiceRef.current.getScript(data.linkedScriptId);
        if (script && script.content) {
          setScriptContent(script.content);
          setSelectedScript(script);

          // Always clean up properties to ensure ONLY registered scripts are used
          if (data.onNodeChange) {
            // Completely replace the node data to remove any legacy properties
            data.onNodeChange(id, {
              linkedScriptId: script.id,
              linkedScriptName: script.name,
              language: script.language,
              scriptContent: script.content,
              description: data.description,
              label: data.label,
              inputSchema: data.inputSchema,
              outputSchema: data.outputSchema,
              // Ensure these are explicitly removed from the node data
              script: undefined,
              useLinkedScript: undefined
            });
          }
        }
      } catch (error) {
        console.error('Error loading linked script:', error);
        // Reset the loaded flag if there was an error, so we can try again
        scriptLoadedRef.current[cacheKey] = false;
      }
    };

    loadLinkedScript();
  }, [data.linkedScriptId, data.scriptContent, data.script, id, data.onNodeChange, data.description, data.label, data.inputSchema, data.outputSchema]);

  // Handle node deletion
  const handleDelete = event => {
    event.stopPropagation();
    if (data.onDelete) {
      data.onDelete(id);
    }
  };

  // Format the script preview - showing only first few lines
  const formatScriptPreview = script => {
    if (!script) return '// No script defined';

    const lines = script.split('\n');
    const previewLines = lines.slice(0, 3);

    return previewLines.join('\n') + (lines.length > 3 ? '\n// ...' : '');
  };

  // Handle selecting an existing script
  const handleScriptSelect = script => {
    if (data.onNodeChange) {
      // Completely replace the node data with only the properties we need
      data.onNodeChange(id, {
        linkedScriptId: script.id,
        linkedScriptName: script.name,
        language: script.language,
        scriptContent: script.content,
        description: data.description,
        label: data.label,
        inputSchema: data.inputSchema,
        outputSchema: data.outputSchema
        // Deliberately not including any script mode properties
      });
    }

    setSelectedScript(script);
    setScriptContent(script.content || '// Script content not available');
  };

  return (
    <div
      className="bg-node-logic-100 dark:bg-node-logic-900/30 text-node-logic-800 dark:text-node-logic-200 border-2 border-node-logic-500
        dark:border-node-logic-600 rounded-md px-4 py-3 min-w-[220px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      {/* Input handle */}
      <Handle
        type="target"
        position={Position.Top}
        id="input"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-logic-600 dark:bg-node-logic-500 border-2 border-node-logic-700 dark:border-node-logic-600"
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <FileCode size={16} className="mr-2 text-node-logic-700 dark:text-node-logic-300" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.script.label', 'Script')}</div>
        </div>

        <div className="flex items-center space-x-2">
          <div className="px-2 py-0.5 bg-node-logic-100 dark:bg-node-logic-800/50 dark:text-node-logic-300 rounded text-xs flex items-center">
            <Link size={12} className="mr-1" />
            {translate('componentProps.workflow.node.script.registered', 'Registered')}
          </div>

          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-node-logic-700 dark:text-node-logic-300 hover:text-node-logic-800 dark:hover:text-node-logic-200"
          >
            {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

        {/* Delete button */}
        {showDeleteButton && (
          <button
            onClick={handleDelete}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Script information */}
      <div className="mt-2 text-xs">
        {data.description && <div className="italic text-node-logic-600 dark:text-node-logic-300 mb-1">{data.description}</div>}

        <div className="text-xs text-node-logic-700 dark:text-node-logic-300 font-medium mb-1 flex justify-between items-center">
          <span>
            {data.linkedScriptId
              ? translate('componentProps.workflow.node.script.linkedScript', 'Linked Script')
              : translate('componentProps.workflow.node.script.inlineScript', 'Inline script')}
            :
          </span>
          <span className="bg-node-logic-100 dark:bg-node-logic-800/50 dark:text-node-logic-300 px-2 py-0.5 rounded text-node-logic-800 font-semibold">
            {data.linkedScriptId
              ? data.linkedScriptName || selectedScript?.name || '-'
              : `${data.language || 'javascript'} · ${String(data.scriptContent || data.script || '').split('\n').length} lines`}
          </span>
        </div>

        <div
          className="bg-white dark:bg-node-logic-800/50 border border-node-logic-200 dark:border-node-logic-700 rounded p-2 text-xs font-mono text-node-logic-900
          dark:text-node-logic-200 overflow-auto max-h-20 whitespace-pre"
        >
          {formatScriptPreview(scriptContent)}
        </div>

        {/* Edit embedded code directly - without this it is invisible */}
        {!data.linkedScriptId && showDetails && (
          <textarea
            value={data.scriptContent || data.script || ''}
            onChange={e =>
              data.onNodeChange &&
              data.onNodeChange(id, {
                scriptContent: e.target.value,
                script: e.target.value
              })
            }
            spellCheck={false}
            rows={10}
            className="input input-sm mt-2 w-full border-node-logic-300 font-mono dark:bg-node-logic-900/30"
            placeholder="# input holds the workflow values, output takes the result"
          />
        )}

        {/* Action buttons for script */}
        <div className="mt-2 flex justify-end space-x-2">
          <button
            onClick={() => setIsScriptSelectModalOpen(true)}
            className="px-2 py-1 text-xs bg-node-logic-100 text-node-logic-800 dark:bg-node-logic-800/50 dark:text-node-logic-300 rounded
              hover:bg-node-logic-200 dark:hover:bg-node-logic-700/50"
            title={
              data.linkedScriptId
                ? translate('componentProps.workflow.node.script.change', 'Change Script')
                : translate('componentProps.workflow.node.script.select', 'Select Script')
            }
          >
            {data.linkedScriptId
              ? translate('componentProps.workflow.node.script.change', 'Change')
              : translate('componentProps.workflow.node.script.select', 'Select Script')}
          </button>
        </div>
      </div>

      {/* Extended details when expanded */}
      {showDetails && (
        <div className="mt-2 pt-2 border-t border-node-logic-200 dark:border-node-logic-700">
          {/* Script details */}
          {selectedScript && (
            <div className="mt-1">
              <div className="text-xs text-node-logic-700 dark:text-node-logic-300">
                <span className="font-medium">{translate('componentProps.workflow.node.script.language', 'Language')}:</span>{' '}
                {selectedScript.language || 'JavaScript'}
              </div>
              {selectedScript.description && (
                <div className="mt-1 text-xs text-node-logic-700 dark:text-node-logic-300">
                  <span className="font-medium">{translate('componentProps.workflow.node.script.description', 'Description')}:</span>{' '}
                  {selectedScript.description}
                </div>
              )}
            </div>
          )}

          {/* Other metadata - REMOVED any script mode information */}
          {data.inputSchema && (
            <div className="mt-2">
              <div className="text-xs font-medium text-node-logic-700 dark:text-node-logic-300">
                {translate('componentProps.workflow.node.script.inputSchema', 'Input Schema')}:
              </div>
              <div
                className="bg-white dark:bg-node-logic-800/50 dark:text-node-logic-200 p-1 border border-node-logic-200 dark:border-node-logic-700 rounded
                text-xs font-mono mt-1"
              >
                {typeof data.inputSchema === 'string' ? data.inputSchema : JSON.stringify(data.inputSchema, null, 2)}
              </div>
            </div>
          )}

          {data.outputSchema && (
            <div className="mt-2">
              <div className="text-xs font-medium text-node-logic-700 dark:text-node-logic-300">
                {translate('componentProps.workflow.node.script.outputSchema', 'Output Schema')}:
              </div>
              <div
                className="bg-white dark:bg-node-logic-800/50 dark:text-node-logic-200 p-1 border border-node-logic-200 dark:border-node-logic-700 rounded
                text-xs font-mono mt-1"
              >
                {typeof data.outputSchema === 'string' ? data.outputSchema : JSON.stringify(data.outputSchema, null, 2)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Output handle */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-logic-600 dark:bg-node-logic-500 border-2 border-node-logic-700 dark:border-node-logic-600"
      />

      {/* Script Selection Modal */}
      <ScriptSelectionModal
        isOpen={isScriptSelectModalOpen}
        onClose={() => setIsScriptSelectModalOpen(false)}
        onSelectScript={handleScriptSelect}
        currentScriptId={data.linkedScriptId}
      />
    </div>
  );
};

export default memo(ScriptNode);
