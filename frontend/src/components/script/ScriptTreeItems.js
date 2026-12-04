import React from 'react';
import { Folder, FileCode, Edit, Trash2, Save, X } from 'lucide-react';
import { RiJavascriptLine } from 'react-icons/ri';
import { isJavaScriptName } from './scriptName';
import { NotJavaScriptBadge } from './NotJavaScriptBadge';

/** One script in the explorer tree, with inline rename and its hover actions. */
export const ScriptRow = ({ script, isSelected, explorer, translate, onScriptSelect }) => {
  const {
    renamingScript, setRenamingScript, scriptNewName, setScriptNewName, scriptRenameError,
    submitScriptRename, startRenamingScript, showContextMenu, confirmScriptDelete
  } = explorer;

  return (
    <div
      className={`group flex items-center justify-between gap-1 py-1 px-2 rounded text-xs transition-colors ${
        isSelected
          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
          : 'text-gray-700 dark:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-gray-800'
      }`}
      onContextMenu={(e) => showContextMenu(e, 'script', script)}
    >
      <div
        className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
        onClick={() => onScriptSelect(script.id)}
      >
        {/* All scripts run in the server JavaScript sandbox. */}
        <RiJavascriptLine className="text-amber-500 flex-shrink-0" size={16} />
        {renamingScript === script.id ? (
          <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              value={scriptNewName}
              onChange={(e) => setScriptNewName(e.target.value)}
              className={`input input-sm flex-1 min-w-0 ${scriptRenameError ? 'input-invalid' : ''}`}
              aria-invalid={Boolean(scriptRenameError)}
              title={scriptRenameError || undefined}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitScriptRename();
                if (e.key === 'Escape') setRenamingScript(null);
              }}
            />
            <button type="button" className="btn-icon" onClick={submitScriptRename} disabled={Boolean(scriptRenameError)}>
              <Save size={13} />
            </button>
            <button type="button" className="btn-icon-danger" onClick={() => setRenamingScript(null)}>
              <X size={13} />
            </button>
          </div>
        ) : (
          <>
            <span className={`truncate font-mono ${isJavaScriptName(script.name) ? '' : 'shrink-0 max-w-[60%]'}`}>{script.name}</span>
            <NotJavaScriptBadge name={script.name} translate={translate} fit />
          </>
        )}
      </div>
      {!renamingScript && (
        <div
          className={`flex items-center shrink-0 transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            className="btn-icon"
            onClick={() => startRenamingScript(script)}
            title={translate('componentProps.script.file.rename', 'Rename')}
          >
            <Edit size={13} />
          </button>
          <button
            type="button"
            className="btn-icon-danger"
            onClick={() => confirmScriptDelete(script)}
            title={translate('componentProps.script.file.delete', 'Delete')}
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

/** The inline form that names a new script. */
export const NewScriptForm = ({ explorer, translate }) => {
  const { newScriptName, setNewScriptName, newScriptNameError, submitNewScript, setAddingScript } = explorer;

  return (
    <div className="flex items-center gap-1 py-1 px-2">
      <FileCode size={14} className="text-blue-500 shrink-0" />
      <input
        type="text"
        value={newScriptName}
        onChange={(e) => setNewScriptName(e.target.value)}
        placeholder={translate('componentProps.script.file.newName', 'script.js')}
        className={`input input-sm flex-1 min-w-0 ${newScriptNameError ? 'input-invalid' : ''}`}
        aria-invalid={Boolean(newScriptNameError)}
        title={newScriptNameError || undefined}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') submitNewScript();
          if (e.key === 'Escape') setAddingScript(false);
        }}
      />
      <button type="button" className="btn-icon" onClick={submitNewScript} disabled={Boolean(newScriptNameError)}>
        <Save size={13} />
      </button>
      <button type="button" className="btn-icon-danger" onClick={() => setAddingScript(false)}>
        <X size={13} />
      </button>
    </div>
  );
};

/** The inline form that names a new folder. */
export const NewFolderForm = ({ explorer, translate }) => {
  const { newFolderName, setNewFolderName, submitNewFolder, setAddingFolder } = explorer;

  return (
    <div className="flex items-center gap-1 py-1 px-2">
      <Folder size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
      <input
        type="text"
        value={newFolderName}
        onChange={(e) => setNewFolderName(e.target.value)}
        placeholder={translate('componentProps.script.folder.newName', 'New Folder')}
        className="input input-sm flex-1 min-w-0"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') submitNewFolder();
          if (e.key === 'Escape') setAddingFolder(false);
        }}
      />
      <button type="button" className="btn-icon" onClick={submitNewFolder}>
        <Save size={13} />
      </button>
      <button type="button" className="btn-icon-danger" onClick={() => setAddingFolder(false)}>
        <X size={13} />
      </button>
    </div>
  );
};
