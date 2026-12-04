import { useState, useEffect } from 'react';
import { scriptNameError } from './scriptName';
import { rootFolderExpansion } from './folderTree';

/** State and handlers of the script explorer: inline create/rename forms, menus and the delete confirmation. */
export default function useScriptFolderExplorer({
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
}) {
  const [expandedFolders, setExpandedFolders] = useState({});
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState(null);
  const [renamingFolder, setRenamingFolder] = useState(null);
  const [folderNewName, setFolderNewName] = useState('');
  const [addingScript, setAddingScript] = useState(false);
  const [newScriptName, setNewScriptName] = useState('');
  const [newScriptFolderId, setNewScriptFolderId] = useState(null);
  const [renamingScript, setRenamingScript] = useState(null);
  const [scriptNewName, setScriptNewName] = useState('');
  const [contextMenuVisible, setContextMenuVisible] = useState(false);
  const [contextMenuPosition, setContextMenuPosition] = useState({ x: 0, y: 0 });
  const [contextMenuTarget, setContextMenuTarget] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });
  // The folder id whose actions dropdown is open, or null.
  const [dropdownMenuVisible, setDropdownMenuVisible] = useState(null);

  // Root folders start expanded.
  useEffect(() => {
    if (folders.length > 0) {
      const expanded = rootFolderExpansion(folders);
      setExpandedFolders(prev => ({
        ...prev,
        ...expanded
      }));
    }
  }, [folders]);

  const toggleFolder = (folderId) => {
    setExpandedFolders(prev => ({
      ...prev,
      [folderId]: !prev[folderId]
    }));
  };

  const handleAddFolder = () => {
    setAddingFolder(true);
    setNewFolderParentId(selectedFolderId);
    setNewFolderName('');
  };

  const startAddingSubfolder = (folderId) => {
    setNewFolderParentId(folderId);
    setAddingFolder(true);
  };

  const submitNewFolder = () => {
    if (newFolderName.trim()) {
      onFolderCreate({
        name: newFolderName.trim(),
        parentId: newFolderParentId
      });
      setAddingFolder(false);
      setNewFolderName('');
    }
  };

  const startRenamingFolder = (folder) => {
    setRenamingFolder(folder.id);
    setFolderNewName(folder.name);
  };

  const submitFolderRename = () => {
    if (folderNewName.trim() && renamingFolder) {
      onFolderRename(renamingFolder, folderNewName.trim());
      setRenamingFolder(null);
      setFolderNewName('');
    }
  };

  const handleAddScript = (folderId) => {
    setAddingScript(true);
    setNewScriptFolderId(folderId);
    setNewScriptName('');
  };

  const newScriptNameError = scriptNameError(newScriptName, translate);
  const scriptRenameError = (() => {
    // Saving under the name a script already has stays allowed (old data such as "test.py").
    const original = scripts.find((x) => x.id === renamingScript);
    if (original && original.name === scriptNewName.trim()) return null;
    return scriptNameError(scriptNewName, translate);
  })();

  const submitNewScript = async () => {
    if (newScriptNameError) return;
    if (newScriptName.trim()) {
      try {
        const success = await onScriptCreate({
          name: newScriptName.trim(),
          folderId: newScriptFolderId,
          content: '',
          language: 'javascript'
        });

        // The form stays open when the parent reports a failure.
        if (success !== false) {
          setAddingScript(false);
          setNewScriptName('');
        }
      } catch (error) {
        // The parent shows the error.
        console.log('Error creating script:', error);
      }
    }
  };

  const startRenamingScript = (script) => {
    setRenamingScript(script.id);
    setScriptNewName(script.name);
  };

  const submitScriptRename = () => {
    if (scriptRenameError) return;
    if (scriptNewName.trim() && renamingScript) {
      onScriptRename(renamingScript, scriptNewName.trim());
      setRenamingScript(null);
      setScriptNewName('');
    }
  };

  const confirmFolderDelete = (folder) => setConfirmDialog({
    isOpen: true,
    title: translate('componentProps.script.folder.delete', 'Delete Folder'),
    message: translate('componentProps.script.folder.confirmDelete', 'Are you sure you want to delete this folder and all its contents?'),
    onConfirm: () => onFolderDelete(folder.id)
  });

  const confirmScriptDelete = (script) => setConfirmDialog({
    isOpen: true,
    title: translate('componentProps.script.file.delete', 'Delete Script'),
    message: translate('componentProps.script.file.confirmDelete', 'Are you sure you want to delete this script?'),
    onConfirm: () => onScriptDelete(script.id)
  });

  const showContextMenu = (e, type, item) => {
    e.preventDefault();
    setContextMenuVisible(true);
    setContextMenuPosition({ x: e.clientX, y: e.clientY });
    setContextMenuTarget({ type, item });
  };

  const hideContextMenu = () => {
    setContextMenuVisible(false);
    setContextMenuTarget(null);
  };

  const handleContextMenuAction = (action) => {
    if (!contextMenuTarget) return;

    const { type, item } = contextMenuTarget;

    if (type === 'folder') {
      switch (action) {
        case 'rename':
          startRenamingFolder(item);
          break;
        case 'delete':
          confirmFolderDelete(item);
          break;
        case 'addFolder':
          startAddingSubfolder(item.id);
          break;
        case 'addScript':
          setNewScriptFolderId(item.id);
          setAddingScript(true);
          break;
        default:
          break;
      }
    } else if (type === 'script') {
      switch (action) {
        case 'rename':
          startRenamingScript(item);
          break;
        case 'delete':
          confirmScriptDelete(item);
          break;
        case 'duplicate':
          onScriptDuplicate(item.id);
          break;
        default:
          break;
      }
    }

    hideContextMenu();
  };

  // Any click elsewhere closes the context menu.
  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenuVisible) {
        hideContextMenu();
      }
    };

    document.addEventListener('click', handleClickOutside);

    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, [contextMenuVisible]);

  const toggleDropdownMenu = (e, folderId) => {
    // Keeps the click from selecting or expanding the folder.
    e.stopPropagation();
    setDropdownMenuVisible(dropdownMenuVisible === folderId ? null : folderId);
  };

  // Any click elsewhere closes the folder dropdowns.
  useEffect(() => {
    const handleClickOutside = () => {
      setDropdownMenuVisible(null);
    };

    document.addEventListener('click', handleClickOutside);

    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, []);

  return {
    expandedFolders,
    toggleFolder,
    addingFolder,
    setAddingFolder,
    newFolderName,
    setNewFolderName,
    newFolderParentId,
    handleAddFolder,
    startAddingSubfolder,
    submitNewFolder,
    renamingFolder,
    setRenamingFolder,
    folderNewName,
    setFolderNewName,
    startRenamingFolder,
    submitFolderRename,
    addingScript,
    setAddingScript,
    newScriptName,
    setNewScriptName,
    newScriptFolderId,
    newScriptNameError,
    handleAddScript,
    submitNewScript,
    renamingScript,
    setRenamingScript,
    scriptNewName,
    setScriptNewName,
    scriptRenameError,
    startRenamingScript,
    submitScriptRename,
    confirmDialog,
    setConfirmDialog,
    confirmFolderDelete,
    confirmScriptDelete,
    contextMenuVisible,
    contextMenuPosition,
    contextMenuTarget,
    showContextMenu,
    handleContextMenuAction,
    dropdownMenuVisible,
    setDropdownMenuVisible,
    toggleDropdownMenu
  };
}
