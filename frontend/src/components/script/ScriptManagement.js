// ScriptManagement.js - the script screen: explorer, editor, versions and properties.
import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Upload, Save, Trash2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import ScriptService from '../../services/ScriptService';
import { PageHeader } from '../ui';
import ScriptFolderExplorer from './ScriptFolderExplorer';
import ImportScriptModal from './ImportScriptModal';
import BatchExportModal from './BatchExportModal';
import ScriptExportMenu from './ScriptExportMenu';
import ScriptWorkspace from './ScriptWorkspace';
import ScriptConfirmDialog from './ScriptConfirmDialog';
import useScriptLibrary from './useScriptLibrary';
import { createLibraryActions } from './scriptLibraryActions';
import { logExecutionResults } from './logScriptExecutionResults';

const ScriptManagement = () => {
  // The outlet context is missing when the screen renders outside the layout.
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { translate } = useDynamicTranslation('componentScript');
  const { getBackendUrl, getApiHeaders } = useAuth();

  // One service instance for the lifetime of the screen.
  const scriptServiceRef = React.useRef(null);
  if (scriptServiceRef.current === null) {
    scriptServiceRef.current = new ScriptService(getBackendUrl, getApiHeaders);
  }
  const scriptService = scriptServiceRef.current;

  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('scripts');
    }
  }, [setActiveMenu]);

  const library = useScriptLibrary({ scriptService, translate });
  const {
    folders, scripts, selectedFolderId, setSelectedFolderId, selectedScriptId, setSelectedScriptId,
    currentScript, scriptContent, isLoading, isDirty, handleScriptChange, saveScript, handleScriptRevert
  } = library;

  // 'editor', 'versions' or 'metadata'
  const [activeTab, setActiveTab] = useState('editor');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showBatchExportModal, setShowBatchExportModal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const actions = createLibraryActions({ scriptService, translate, library, setShowImportModal });

  return (
    <div className="flex flex-col" style={{ minHeight: 'calc(100vh - 7rem)' }}>
      <PageHeader
        title={translate('componentProps.script.title', 'Script Management')}
        description={translate('componentProps.script.subtitle', 'Write, version and execute JavaScript snippets in the server sandbox.')}
        count={isLoading ? undefined : scripts.length}
      >
        <button
          type="button"
          onClick={() => setShowImportModal(true)}
          className="cx-btn"
        >
          <Upload size={13} />
          {translate('componentProps.script.import.button', 'Import')}
        </button>

        <ScriptExportMenu
          currentScript={currentScript}
          translate={translate}
          onBatchExport={() => setShowBatchExportModal(true)}
        />

        {currentScript && isDirty && (
          <button
            type="button"
            onClick={saveScript}
            className="cx-btn cx-btn--primary"
          >
            <Save size={13} />
            {translate('componentProps.common.save', 'Save')}
          </button>
        )}

        {currentScript && (
          <button
            type="button"
            onClick={() => setConfirmDialog({
              isOpen: true,
              title: translate('componentProps.script.file.delete', 'Delete Script'),
              message: translate('componentProps.script.file.confirmDelete', 'Are you sure you want to delete this script?'),
              onConfirm: () => actions.handleScriptDelete(currentScript.id)
            })}
            className="cx-btn cx-btn--danger"
          >
            <Trash2 size={13} />
            {translate('componentProps.common.delete', 'Delete')}
          </button>
        )}
      </PageHeader>

      {/* IDE Split Workbench */}
      <div
        className="flex-1 flex overflow-hidden rounded border"
        style={{
          borderColor: 'var(--apb-border)',
          background: 'var(--apb-surface)',
          minHeight: 'calc(100vh - 13.5rem)'
        }}
      >
        {/* Left sidebar - Script Explorer (single surface, no nested card) */}
        <div
          className="w-64 shrink-0 border-r flex flex-col overflow-hidden"
          style={{ borderColor: 'var(--apb-border)', background: 'var(--apb-surface-sunken)' }}
        >
          <ScriptFolderExplorer
            folders={folders}
            scripts={scripts}
            onFolderSelect={setSelectedFolderId}
            onScriptSelect={setSelectedScriptId}
            onFolderCreate={actions.handleFolderCreate}
            onFolderRename={actions.handleFolderRename}
            onFolderDelete={actions.handleFolderDelete}
            onScriptCreate={actions.handleScriptCreate}
            onScriptRename={actions.handleScriptRename}
            onScriptDelete={actions.handleScriptDelete}
            onScriptDuplicate={actions.handleScriptDuplicate}
            selectedFolderId={selectedFolderId}
            selectedScriptId={selectedScriptId}
          />
        </div>

        {/* Main IDE area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <ScriptWorkspace
            translate={translate}
            isLoading={isLoading}
            currentScript={currentScript}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            isDirty={isDirty}
            scriptContent={scriptContent}
            onScriptChange={handleScriptChange}
            onScriptExecute={logExecutionResults}
            getBackendUrl={getBackendUrl}
            getApiHeaders={getApiHeaders}
            scriptService={scriptService}
            onRevert={handleScriptRevert}
            onVersionCreate={actions.handleVersionCreate}
            onMetadataUpdate={actions.handleScriptMetadataUpdate}
          />
        </div>
      </div>

      {showImportModal && (
        <ImportScriptModal
          onClose={() => setShowImportModal(false)}
          onImport={actions.handleImportScript}
          folders={folders}
          currentFolderId={selectedFolderId}
        />
      )}

      {showBatchExportModal && (
        <BatchExportModal
          onClose={() => setShowBatchExportModal(false)}
          onExport={actions.handleBatchExport}
          scripts={scripts}
          folders={folders}
        />
      )}

      {confirmDialog.isOpen && (
        <ScriptConfirmDialog
          confirmDialog={confirmDialog}
          setConfirmDialog={setConfirmDialog}
          translate={translate}
          titleId="scriptmanagement-dialog-title"
          icon={<AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />}
        />
      )}
    </div>
  );
};

export default ScriptManagement;
