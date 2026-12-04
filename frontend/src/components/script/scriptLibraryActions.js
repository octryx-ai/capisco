import { toast } from 'react-toastify';
import { exportScriptsAsZip } from '../../utils/scriptImportExport';
import { getDefaultScript } from './scriptStarterTemplate';

/**
 * The folder, script, import and export handlers of the script screen, built on every render.
 * They save through the ScriptService, update the library state and report the outcome as a toast.
 */
export const createLibraryActions = ({ scriptService, translate, library, setShowImportModal }) => {
  const {
    folders, setFolders, scripts, setScripts, selectedFolderId, setSelectedFolderId,
    selectedScriptId, setSelectedScriptId, currentScript, setCurrentScript, setScriptContent
  } = library;

  const handleFolderCreate = async (folderData) => {
    try {
      const newFolder = await scriptService.createFolder(folderData);
      setFolders([...folders, newFolder]);
    } catch (error) {
      console.error('Error creating folder:', error);
      toast.error(translate('componentProps.script.errors.folderCreateFailed', 'Failed to create folder'));
    }
  };

  const handleFolderRename = async (folderId, newName) => {
    try {
      const folder = folders.find(f => f.id === folderId);
      if (!folder) return;

      await scriptService.updateFolder(folderId, { ...folder, name: newName });

      setFolders(prevFolders =>
        prevFolders.map(folder =>
          folder.id === folderId ? { ...folder, name: newName } : folder
        )
      );

      toast.success(translate('componentProps.script.success.folderRenamed', 'Folder renamed successfully'));
    } catch (error) {
      console.error('Error renaming folder:', error);
      toast.error(translate('componentProps.script.errors.folderRenameFailed', 'Failed to rename folder'));
    }
  };

  const handleFolderDelete = async (folderId) => {
    try {
      await scriptService.deleteFolder(folderId);

      setFolders(prevFolders => prevFolders.filter(folder => folder.id !== folderId));

      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }

      // The scripts of the folder are gone too.
      setScripts(prevScripts => prevScripts.filter(script => script.folderId !== folderId));

      toast.success(translate('componentProps.script.success.folderDeleted', 'Folder deleted successfully'));
    } catch (error) {
      console.error('Error deleting folder:', error);
      toast.error(translate('componentProps.script.errors.folderDeleteFailed', 'Failed to delete folder'));
    }
  };

  // Resolves to false on failure, so the explorer keeps its create form open.
  const handleScriptCreate = async (scriptData) => {
    try {
      const content = scriptData.content || getDefaultScript(scriptData.language);

      const newScript = await scriptService.createScript({
        ...scriptData,
        content
      });

      setScripts([...scripts, newScript]);
      setSelectedScriptId(newScript.id);

      toast.success(translate('componentProps.script.success.scriptCreated', 'Script created successfully'));
    } catch (error) {
      console.error('Error creating script:', error);
      toast.error(error.message || translate('componentProps.script.errors.scriptCreateFailed', 'Failed to create script'));
      return false;
    }

    return true;
  };

  const handleScriptRename = async (scriptId, newName) => {
    try {
      const script = scripts.find(s => s.id === scriptId);
      if (!script) return;

      // All scripts use JavaScript in the server sandbox.
      const language = 'javascript';

      await scriptService.updateScript(scriptId, { ...script, name: newName, language });

      setScripts(prevScripts =>
        prevScripts.map(script =>
          script.id === scriptId ? { ...script, name: newName, language } : script
        )
      );

      if (currentScript && currentScript.id === scriptId) {
        setCurrentScript({
          ...currentScript,
          name: newName,
          language
        });
      }

      toast.success(translate('componentProps.script.success.scriptRenamed', 'Script renamed successfully'));
      return true;
    } catch (error) {
      console.error('Error renaming script:', error);
      toast.error(error.message || translate('componentProps.script.errors.scriptRenameFailed', 'Failed to rename script'));
      return false;
    }
  };

  const handleScriptDelete = async (scriptId) => {
    try {
      await scriptService.deleteScript(scriptId);

      setScripts(prevScripts => prevScripts.filter(script => script.id !== scriptId));

      if (selectedScriptId === scriptId) {
        setSelectedScriptId(null);
        setCurrentScript(null);
        setScriptContent('');
      }

      toast.success(translate('componentProps.script.success.scriptDeleted', 'Script deleted successfully'));
    } catch (error) {
      console.error('Error deleting script:', error);
      toast.error(translate('componentProps.script.errors.scriptDeleteFailed', 'Failed to delete script'));
    }
  };

  const handleScriptDuplicate = async (scriptId) => {
    try {
      const script = scripts.find(s => s.id === scriptId);
      if (!script) return;

      const newName = `${script.name} (${translate('componentProps.script.copy', 'copy')})`;

      // Without the id the service creates a new script.
      const duplicatedScript = await scriptService.createScript({
        ...script,
        id: undefined,
        name: newName,
        content: script.content
      });

      setScripts([...scripts, duplicatedScript]);
      setSelectedScriptId(duplicatedScript.id);

      toast.success(translate('componentProps.script.success.scriptDuplicated', 'Script duplicated successfully'));
    } catch (error) {
      console.error('Error duplicating script:', error);
      toast.error(translate('componentProps.script.errors.scriptDuplicateFailed', 'Failed to duplicate script'));
    }
  };

  const handleScriptMetadataUpdate = async (updatedScript) => {
    try {
      await scriptService.updateScript(updatedScript.id, updatedScript);

      setScripts(prevScripts =>
        prevScripts.map(script =>
          script.id === updatedScript.id ? updatedScript : script
        )
      );
      setCurrentScript(updatedScript);

      toast.success(translate('componentProps.script.success.metadataUpdated', 'Script properties updated successfully'));
    } catch (error) {
      console.error('Error updating script metadata:', error);
      toast.error(translate('componentProps.script.errors.metadataUpdateFailed', 'Failed to update script properties'));
    }
  };

  const handleVersionCreate = async () => {
    toast.success(translate('componentProps.script.success.versionCreated', 'Version created successfully'));
  };

  const handleBatchExport = async (selectedScripts) => {
    const success = await exportScriptsAsZip(selectedScripts, folders, true);

    if (success) {
      toast.success(translate('componentProps.script.success.batchExported', '{count} scripts exported successfully', {
        count: selectedScripts.length
      }));
    } else {
      toast.error(translate('componentProps.script.errors.batchExportFailed', 'Failed to export scripts'));
    }
  };

  const handleImportScript = async (importData) => {
    try {
      const newScript = await scriptService.importScript(importData);

      setScripts([...scripts, newScript]);
      setSelectedScriptId(newScript.id);
      setShowImportModal(false);

      toast.success(translate('componentProps.script.success.imported', 'Script imported successfully'));
    } catch (error) {
      console.error('Error importing script:', error);
      toast.error(translate('componentProps.script.errors.importFailed', 'Failed to import script'));
    }
  };

  return {
    handleFolderCreate,
    handleFolderRename,
    handleFolderDelete,
    handleScriptCreate,
    handleScriptRename,
    handleScriptDelete,
    handleScriptDuplicate,
    handleScriptMetadataUpdate,
    handleVersionCreate,
    handleBatchExport,
    handleImportScript
  };
};
