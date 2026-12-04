import React from 'react';
import { FileCode } from 'lucide-react';
import { Loading } from '../ui';
import { NotJavaScriptBadge } from './NotJavaScriptBadge';
import ScriptBackendExecution from './ScriptBackendExecution';
import ScriptVersionControl from './ScriptVersionControl';
import ScriptMetadata from './ScriptMetadata';

const tabClass = active =>
  `py-2 px-1 -mb-px text-sm border-b-2 transition-colors ${active ? 'border-blue-600 text-gray-900 dark:text-gray-100 font-semibold' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 font-medium'}`;

/** The main IDE area: the editor, versions and properties tabs of the selected script. */
const ScriptWorkspace = ({
  translate,
  isLoading,
  currentScript,
  activeTab,
  setActiveTab,
  isDirty,
  scriptContent,
  onScriptChange,
  onScriptExecute,
  getBackendUrl,
  getApiHeaders,
  scriptService,
  onRevert,
  onVersionCreate,
  onMetadataUpdate
}) => {
  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loading label={translate('componentProps.common.loading', 'Loading...')} />
      </div>
    );
  }

  if (!currentScript) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <FileCode className="h-8 w-8 text-gray-400 dark:text-gray-500 mx-auto" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mt-3">
            {translate('componentProps.script.noSelection.title', 'No Script Selected')}
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {translate('componentProps.script.noSelection.description', 'Select a script from the explorer or create a new one to get started.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Active File + Underline Tabs Bar */}
      <div
        className="border-b px-4 flex items-center justify-between gap-4 shrink-0"
        style={{ borderColor: 'var(--apb-border)', background: 'var(--apb-surface)' }}
      >
        <div className="flex items-center gap-4">
          <button type="button" className={tabClass(activeTab === 'editor')} onClick={() => setActiveTab('editor')}>
            {translate('componentProps.script.tabs.editor', 'Editor')}
          </button>
          <button type="button" className={tabClass(activeTab === 'versions')} onClick={() => setActiveTab('versions')}>
            {translate('componentProps.script.tabs.versions', 'Versions')}
          </button>
          <button type="button" className={tabClass(activeTab === 'metadata')} onClick={() => setActiveTab('metadata')}>
            {translate('componentProps.script.tabs.properties', 'Properties')}
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-mono text-gray-700 dark:text-gray-300 truncate max-w-xs">{currentScript.name}</span>
          <NotJavaScriptBadge name={currentScript.name} translate={translate} />
          {isDirty && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Unsaved
            </span>
          )}
        </div>
      </div>

      {/* Tab content */}
      <div className={`flex-1 overflow-auto ${activeTab === 'editor' ? '' : 'p-4'}`}>
        {activeTab === 'editor' && (
          <ScriptBackendExecution
            value={scriptContent}
            onChange={onScriptChange}
            onExecute={onScriptExecute}
            language="javascript"
            height="320px"
            scriptId={currentScript ? currentScript.id : null}
            getBackendUrl={getBackendUrl}
            getApiHeaders={getApiHeaders}
            preferDraft={isDirty}
          />
        )}

        {activeTab === 'versions' && (
          <ScriptVersionControl
            scriptId={currentScript.id}
            currentContent={scriptContent}
            scriptService={scriptService}
            onRevert={onRevert}
            onVersionCreate={onVersionCreate}
          />
        )}

        {activeTab === 'metadata' && <ScriptMetadata script={currentScript} onUpdate={onMetadataUpdate} />}
      </div>
    </>
  );
};

export default ScriptWorkspace;
