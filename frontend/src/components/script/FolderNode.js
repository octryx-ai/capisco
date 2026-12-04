import React from 'react';
import { Folder, FolderOpen, ChevronRight, ChevronDown, MoreHorizontal, FilePlus, Save, X } from 'lucide-react';
import { FolderActionsDropdown } from './ExplorerMenus';
import { ScriptRow, NewScriptForm, NewFolderForm } from './ScriptTreeItems';

/** One folder of the explorer tree with its sub folders, scripts and inline forms (recursive). */
const FolderNode = ({ folder, explorer, translate, selectedFolderId, selectedScriptId, onFolderSelect, onScriptSelect }) => {
  const {
    expandedFolders, toggleFolder, dropdownMenuVisible, toggleDropdownMenu, showContextMenu, handleAddScript,
    renamingFolder, setRenamingFolder, folderNewName, setFolderNewName, submitFolderRename,
    addingScript, newScriptFolderId, addingFolder, newFolderParentId
  } = explorer;
  const isExpanded = expandedFolders[folder.id];
  const isSelected = selectedFolderId === folder.id;
  const isDropdownOpen = dropdownMenuVisible === folder.id;

  return (
    <div className="select-none">
      <div
        className={`group flex items-center justify-between gap-1 py-1 px-2 rounded text-xs transition-colors ${
          isSelected
            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
            : 'text-gray-700 dark:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-gray-800'
        }`}
        onContextMenu={(e) => showContextMenu(e, 'folder', folder)}
      >
        <div
          className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
          onClick={() => {
            toggleFolder(folder.id);
            onFolderSelect(folder.id);
          }}
        >
          <span className="text-gray-400 dark:text-gray-500 shrink-0">
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
          <span className="text-amber-600 dark:text-amber-400 shrink-0">
            {isExpanded ? <FolderOpen size={14} /> : <Folder size={14} />}
          </span>
          {renamingFolder === folder.id ? (
            <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                value={folderNewName}
                onChange={(e) => setFolderNewName(e.target.value)}
                className="input input-sm flex-1 min-w-0"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitFolderRename();
                  if (e.key === 'Escape') setRenamingFolder(null);
                }}
              />
              <button type="button" className="btn-icon" onClick={submitFolderRename}>
                <Save size={13} />
              </button>
              <button type="button" className="btn-icon-danger" onClick={() => setRenamingFolder(null)}>
                <X size={13} />
              </button>
            </div>
          ) : (
            <span className="truncate">{folder.name}</span>
          )}
        </div>
        {!renamingFolder && (
          <div className="flex items-center shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              className="btn-icon"
              onClick={(e) => {
                e.stopPropagation();
                handleAddScript(folder.id);
              }}
              title={translate('componentProps.script.folder.addScript', 'Add Script')}
            >
              <FilePlus size={13} />
            </button>
            <div className="relative">
              <button
                type="button"
                className="btn-icon"
                onClick={(e) => toggleDropdownMenu(e, folder.id)}
                title={translate('componentProps.script.folder.more', 'More Options')}
              >
                <MoreHorizontal size={13} />
              </button>

              {isDropdownOpen && <FolderActionsDropdown folder={folder} explorer={explorer} translate={translate} />}
            </div>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="pl-4 border-l ml-2.5" style={{ borderColor: 'var(--apb-border)' }}>
          {folder.children.map((child) => (
            <FolderNode
              key={child.id}
              folder={child}
              explorer={explorer}
              translate={translate}
              selectedFolderId={selectedFolderId}
              selectedScriptId={selectedScriptId}
              onFolderSelect={onFolderSelect}
              onScriptSelect={onScriptSelect}
            />
          ))}

          {folder.scripts.map((script) => (
            <ScriptRow
              key={script.id}
              script={script}
              isSelected={selectedScriptId === script.id}
              explorer={explorer}
              translate={translate}
              onScriptSelect={onScriptSelect}
            />
          ))}

          {addingScript && newScriptFolderId === folder.id && <NewScriptForm explorer={explorer} translate={translate} />}

          {addingFolder && newFolderParentId === folder.id && <NewFolderForm explorer={explorer} translate={translate} />}
        </div>
      )}
    </div>
  );
};

export default FolderNode;
