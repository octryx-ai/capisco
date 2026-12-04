import React from 'react';
import { Edit, Trash2, FolderPlus, FilePlus, Copy } from 'lucide-react';

const MenuItem = ({ danger = false, onClick, children }) => (
  <button
    type="button"
    className={danger
      ? 'w-full text-left px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2'
      : 'w-full text-left px-3 py-1.5 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2'}
    onClick={onClick}
  >
    {children}
  </button>
);

const MenuDivider = () => <div className="my-1 border-t" style={{ borderColor: 'var(--apb-border)' }} />;

/** The "more" dropdown of one folder row. */
export const FolderActionsDropdown = ({ folder, explorer, translate }) => {
  const { startAddingSubfolder, handleAddScript, startRenamingFolder, confirmFolderDelete, setDropdownMenuVisible } = explorer;
  // Every entry keeps its click from reaching the folder row, then closes the dropdown.
  const run = (action) => (e) => {
    e.stopPropagation();
    action();
    setDropdownMenuVisible(null);
  };

  return (
    <div
      className="absolute right-0 mt-1 w-44 rounded border z-40 py-1"
      style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
    >
      <MenuItem onClick={run(() => startAddingSubfolder(folder.id))}>
        <FolderPlus size={13} className="text-gray-500 dark:text-gray-400" />
        {translate('componentProps.script.folder.addSubfolder', 'New Subfolder')}
      </MenuItem>
      <MenuItem onClick={run(() => handleAddScript(folder.id))}>
        <FilePlus size={13} className="text-gray-500 dark:text-gray-400" />
        {translate('componentProps.script.folder.addScript', 'New Script')}
      </MenuItem>
      <MenuDivider />
      <MenuItem onClick={run(() => startRenamingFolder(folder))}>
        <Edit size={13} className="text-gray-500 dark:text-gray-400" />
        {translate('componentProps.script.folder.rename', 'Rename')}
      </MenuItem>
      <MenuItem danger onClick={run(() => confirmFolderDelete(folder))}>
        <Trash2 size={13} />
        {translate('componentProps.script.folder.delete', 'Delete')}
      </MenuItem>
    </div>
  );
};

/** The right-click menu of a folder or script, placed at the mouse position. */
export const ExplorerContextMenu = ({ explorer, translate }) => {
  const { contextMenuPosition, contextMenuTarget, handleContextMenuAction } = explorer;

  return (
    <div
      className="fixed rounded border py-1 z-50 w-44"
      style={{
        top: contextMenuPosition.y,
        left: contextMenuPosition.x,
        background: 'var(--apb-surface)',
        borderColor: 'var(--apb-border)'
      }}
    >
      {contextMenuTarget.type === 'folder' && (
        <>
          <MenuItem onClick={() => handleContextMenuAction('addFolder')}>
            <FolderPlus size={13} className="text-gray-500 dark:text-gray-400" />
            {translate('componentProps.script.folder.addSubfolder', 'New Subfolder')}
          </MenuItem>
          <MenuItem onClick={() => handleContextMenuAction('addScript')}>
            <FilePlus size={13} className="text-gray-500 dark:text-gray-400" />
            {translate('componentProps.script.folder.addScript', 'New Script')}
          </MenuItem>
          <MenuDivider />
          <MenuItem onClick={() => handleContextMenuAction('rename')}>
            <Edit size={13} className="text-gray-500 dark:text-gray-400" />
            {translate('componentProps.script.folder.rename', 'Rename')}
          </MenuItem>
          <MenuItem danger onClick={() => handleContextMenuAction('delete')}>
            <Trash2 size={13} />
            {translate('componentProps.script.folder.delete', 'Delete')}
          </MenuItem>
        </>
      )}
      {contextMenuTarget.type === 'script' && (
        <>
          <MenuItem onClick={() => handleContextMenuAction('rename')}>
            <Edit size={13} className="text-gray-500 dark:text-gray-400" />
            {translate('componentProps.script.file.rename', 'Rename')}
          </MenuItem>
          <MenuItem onClick={() => handleContextMenuAction('duplicate')}>
            <Copy size={13} className="text-gray-500 dark:text-gray-400" />
            {translate('componentProps.script.file.duplicate', 'Duplicate')}
          </MenuItem>
          <MenuItem danger onClick={() => handleContextMenuAction('delete')}>
            <Trash2 size={13} />
            {translate('componentProps.script.file.delete', 'Delete')}
          </MenuItem>
        </>
      )}
    </div>
  );
};
