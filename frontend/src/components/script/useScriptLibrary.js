import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-toastify';
import { loadFoldersWithRetry } from './loadScriptFolders';

/** Folders, scripts, the selection and the edited content of the script screen, loaded from the ScriptService. */
export default function useScriptLibrary({ scriptService, translate }) {
  const [folders, setFolders] = useState([]);
  const [scripts, setScripts] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [selectedScriptId, setSelectedScriptId] = useState(null);
  const [currentScript, setCurrentScript] = useState(null);
  const [scriptContent, setScriptContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const foldersData = await loadFoldersWithRetry(scriptService);
      setFolders(foldersData);

      const scriptsData = await scriptService.getAllScripts();
      setScripts(scriptsData);
      if (scriptsData.length > 0) {
        setSelectedScriptId((prev) => prev || scriptsData[0].id);
      }
    } catch (error) {
      console.error('Error loading script data:', error);
      toast.error(translate('componentProps.script.errors.loadFailed', 'Failed to load scripts'));
    } finally {
      setIsLoading(false);
    }
  };

  // Loads only once, even if the effect runs twice.
  const dataLoadedRef = useRef(false);

  useEffect(() => {
    if (!dataLoadedRef.current) {
      dataLoadedRef.current = true;
      loadData();
    }
  }, []);

  // Loads the script details whenever the selection changes.
  useEffect(() => {
    console.log("ScriptManagement: selectedScriptId changed to", selectedScriptId);

    if (!selectedScriptId) {
      console.log("ScriptManagement: No script selected, clearing state");
      setCurrentScript(null);
      setScriptContent('');
      return;
    }

    console.log("ScriptManagement: Loading script with ID", selectedScriptId);

    // Ignores a response that arrives after the selection changed or the screen closed.
    let isMounted = true;
    const loadScript = async () => {
      try {
        const script = await scriptService.getScript(selectedScriptId);

        if (!isMounted) return;

        console.log("ScriptManagement: Script loaded successfully:", script);

        setCurrentScript(script);

        const content = script.content || '';
        console.log("ScriptManagement: Setting content length:", content.length);
        setScriptContent(content);

        setIsDirty(false);
      } catch (error) {
        if (isMounted) {
          console.error(`Error loading script ${selectedScriptId}:`, error);
          toast.error(translate('componentProps.script.errors.loadScriptFailed', 'Failed to load script details'));
        }
      }
    };

    loadScript();

    return () => {
      isMounted = false;
    };
  // scriptService is a stable ref, so it is not a dependency.
  }, [selectedScriptId, translate]);

  const handleScriptChange = useCallback((newContent) => {
    setScriptContent(newContent);
    setIsDirty(true);
  }, []);

  const saveScript = async () => {
    if (!currentScript || !isDirty) return;

    try {
      const updatedScript = {
        ...currentScript,
        content: scriptContent
      };

      await scriptService.updateScript(currentScript.id, updatedScript);

      setScripts(prevScripts =>
        prevScripts.map(script =>
          script.id === currentScript.id ? { ...script, content: scriptContent } : script
        )
      );

      setIsDirty(false);

      toast.success(translate('componentProps.script.success.saved', 'Script saved successfully'));
    } catch (error) {
      console.error('Error saving script:', error);
      toast.error(translate('componentProps.script.errors.saveFailed', 'Failed to save script'));
    }
  };

  const handleScriptRevert = async (version) => {
    try {
      const versionData = await scriptService.getScriptVersion(currentScript.id, version.id);

      setScriptContent(versionData.content);
      setIsDirty(true);

      toast.info(translate('componentProps.script.info.reverted', 'Reverted to version: {name}', { name: version.name || version.id }));
    } catch (error) {
      console.error('Error reverting script to version:', error);
      toast.error(translate('componentProps.script.errors.revertFailed', 'Failed to revert to selected version'));
    }
  };

  return {
    folders,
    setFolders,
    scripts,
    setScripts,
    selectedFolderId,
    setSelectedFolderId,
    selectedScriptId,
    setSelectedScriptId,
    currentScript,
    setCurrentScript,
    scriptContent,
    setScriptContent,
    isLoading,
    isDirty,
    handleScriptChange,
    saveScript,
    handleScriptRevert
  };
}
