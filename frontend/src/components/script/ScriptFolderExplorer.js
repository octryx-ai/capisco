// ScriptFolderExplorer.js - the folder tree for browsing and organizing scripts.
import React from 'react';
import { FileCode, FolderPlus, FilePlus, AlertTriangle } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import useScriptFolderExplorer from './useScriptFolderExplorer';
import { buildFolderTree } from './folderTree';
import FolderNode from './FolderNode';
import { ScriptRow, NewScriptForm, NewFolderForm } from './ScriptTreeItems';
import { ExplorerContextMenu } from './ExplorerMenus';
import ScriptConfirmDialog from './ScriptConfirmDialog';

export { NotJavaScriptBadge } from './NotJavaScriptBadge';

const ScriptFolderExplorer = ({
  folders = [],
  scripts = [],
  onFolderSelect,
  onScriptSelect,
  onFolderCreate,
  onFolderRename,
  onFolderDelete,
  onScriptCreate,
  onScriptRename,
  onScriptDelete,
  onScriptDuplicate,
  selectedFolderId,
  selectedScriptId
}) => {
  const { translate } = useDynamicTranslation('componentScript');
  const explorer = useScriptFolderExplorer({
    folders,
    scripts,
    selectedFolderId,
    translate,
    onFolderCreate,
    onFolderRename,
    onFolderDelete,
    onScriptCreate,
    onScriptRename,
    onScriptDelete,
    onScriptDuplicate
  });
  const {
    addingFolder, addingScript, newFolderParentId, newScriptFolderId, handleAddFolder, handleAddScript,
    contextMenuVisible, contextMenuTarget, confirmDialog, setConfirmDialog
  } = explorer;

  const folderTree = buildFolderTree(folders, scripts);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Explorer Header */}
      <div
        className="flex items-center justify-between px-3 py-2 border-b shrink-0"
        style={{ borderColor: 'var(--apb-border)' }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            {translate('componentProps.script.explorer.title', 'Scripts')}
          </span>
          <span className="text-[11px] tabular-nums text-gray-400 dark:text-gray-500">
            {scripts.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn-icon"
            onClick={handleAddFolder}
            title={translate('componentProps.script.folder.add', 'New Folder')}
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => handleAddScript(null)}
            title={translate('componentProps.script.file.add', 'New Script')}
          >
            <FilePlus size={14} />
          </button>
        </div>
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {folderTree.map((folder) => (
          <FolderNode
            key={folder.id}
            folder={folder}
            explorer={explorer}
            translate={translate}
            selectedFolderId={selectedFolderId}
            selectedScriptId={selectedScriptId}
            onFolderSelect={onFolderSelect}
            onScriptSelect={onScriptSelect}
          />
        ))}

        {folders.length === 0 && scripts.length === 0 && !addingScript && !addingFolder && (
          <div className="px-2 py-8 text-center">
            <FileCode size={24} className="mx-auto text-gray-400 dark:text-gray-500" />
            <p className="mt-2 text-xs font-medium text-gray-700 dark:text-gray-300">
              {translate('componentProps.script.explorer.empty.title', 'No scripts yet')}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {translate('componentProps.script.explorer.empty.description', 'Create your first script to get started.')}
            </p>
            <div className="mt-3 flex flex-col gap-2 items-center">
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => handleAddScript(null)}
              >
                <FilePlus size={13} className="mr-1" />
                {translate('componentProps.script.file.add', 'New Script')}
              </button>
              <button
                type="button"
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                onClick={handleAddFolder}
              >
                {translate('componentProps.script.folder.add', 'New Folder')}
              </button>
            </div>
          </div>
        )}

        {/* Scripts not in any folder */}
        {scripts.filter((script) => !script.folderId).map((script) => (
          <ScriptRow
            key={script.id}
            script={script}
            isSelected={selectedScriptId === script.id}
            explorer={explorer}
            translate={translate}
            onScriptSelect={onScriptSelect}
          />
        ))}

        {/* Root level create forms */}
        {addingScript && newScriptFolderId === null && <NewScriptForm explorer={explorer} translate={translate} />}
        {addingFolder && newFolderParentId === null && <NewFolderForm explorer={explorer} translate={translate} />}
      </div>

      {contextMenuVisible && contextMenuTarget && <ExplorerContextMenu explorer={explorer} translate={translate} />}

      {confirmDialog.isOpen && (
        <ScriptConfirmDialog
          confirmDialog={confirmDialog}
          setConfirmDialog={setConfirmDialog}
          translate={translate}
          titleId="scriptfolderexplorer-dialog-title"
          icon={<AlertTriangle size={18} className="text-amber-500 shrink-0" />}
        />
      )}
    </div>
  );
};

export default ScriptFolderExplorer;
