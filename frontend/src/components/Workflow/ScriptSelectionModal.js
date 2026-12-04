import React, { useState, useEffect, useRef } from 'react';
import { X, Search, FileCode, Check } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import ScriptService from '../../services/ScriptService';
import { useAuth } from '../../context/AuthContext';
import { RiJavascriptLine } from "react-icons/ri";
import { TbBrandTypescript } from "react-icons/tb";
import { DialogShell } from '../ui';
import { Loading } from '../ui';

const ScriptSelectionModal = ({ isOpen, onClose, onSelectScript, currentScriptId }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [scripts, setScripts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedScript, setSelectedScript] = useState(currentScriptId);
  const [scriptFolders, setScriptFolders] = useState([]);
  const [currentFolder, setCurrentFolder] = useState(null);
  
  // Use refs to avoid recreating the service on every render and to track data loading
  const scriptServiceRef = useRef(null);
  const dataLoadedRef = useRef(false);

  // Initialize script service just once
  if (!scriptServiceRef.current) {
    scriptServiceRef.current = new ScriptService(getBackendUrl, getApiHeaders);
  }

  // Load scripts only when component opens for the first time
  useEffect(() => {
    // Only load data when modal is open and data hasn't been loaded yet
    if (isOpen && !dataLoadedRef.current) {
      fetchScripts();
    }
    
    // Clean up function to reset the data loading flag when component unmounts or modal closes
    return () => {
      if (!isOpen) {
        // Reset the data loaded flag when the modal closes
        // This ensures we'll reload data next time the modal opens
        dataLoadedRef.current = false;
      }
    };
  }, [isOpen]);

  // Fetch scripts and folders from the API
  const fetchScripts = async () => {
    setIsLoading(true);
    try {
      // Get all scripts
      const scriptsData = await scriptServiceRef.current.getAllScripts();
      setScripts(scriptsData);

      // Get all folders
      const foldersData = await scriptServiceRef.current.getAllFolders();
      setScriptFolders(foldersData);
      
      // Mark data as loaded to prevent refetching
      dataLoadedRef.current = true;
    } catch (error) {
      console.error('Error loading scripts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter scripts based on search term and current folder
  const filteredScripts = scripts.filter(script => {
    // Match search term
    const matchesSearch = !searchTerm || 
      script.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (script.description && script.description.toLowerCase().includes(searchTerm.toLowerCase()));
    
    // Match folder filter
    const matchesFolder = !currentFolder || script.folderId === currentFolder;
    
    return matchesSearch && matchesFolder;
  });

  // Get script icon based on language
  const getScriptIcon = (language) => {
    switch (language?.toLowerCase()) {
      case 'javascript':
        return <RiJavascriptLine className="text-yellow-500" size={18} />;
      case 'typescript':
        return <TbBrandTypescript className="text-blue-500" size={18} />;
      default:
        return <FileCode size={16} className="text-blue-500" />;
    }
  };

  // Handle script selection
  const handleSelectScript = (script) => {
    setSelectedScript(script.id);
  };

  // Confirm script selection
  const handleConfirmSelection = () => {
    const selected = scripts.find(s => s.id === selectedScript);
    if (selected) {
      onSelectScript(selected);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <DialogShell onClose={onClose} width="48rem" labelledBy="scriptselectionmodal-dialog-title">
        <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h2 id="scriptselectionmodal-dialog-title" className="text-base font-semibold text-gray-900">
            {translate('componentProps.workflow.scriptSelect.title', 'Select Script')}
          </h2>
          <button onClick={onClose} className="btn-icon">
            <X size={20} />
          </button>
        </div>

        {/* Search and Filter Controls */}
        <div className="px-6 py-3 border-b border-gray-200">
          <div className="flex items-center">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={16} className="text-gray-400" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={translate('componentProps.workflow.scriptSelect.searchPlaceholder', 'Search scripts...')}
                className="input w-full pl-10 pr-3 leading-5"
              />
            </div>

            {/* Folder filter dropdown */}
            <div className="ml-4">
              <select
                value={currentFolder || ''}
                onChange={(e) => setCurrentFolder(e.target.value ? Number(e.target.value) : null)}
                className="input w-full pl-3 pr-10"
              >
                <option value="">{translate('componentProps.workflow.scriptSelect.allFolders', 'All Folders')}</option>
                {scriptFolders.map(folder => (
                  <option key={folder.id} value={folder.id}>{folder.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Script list */}
        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <Loading />
          ) : filteredScripts.length === 0 ? (
            <div className="text-center py-10 text-gray-500 dark:text-gray-400">
              {translate('componentProps.workflow.scriptSelect.noScriptsFound', 'No scripts found matching your criteria.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredScripts.map(script => (
                <div
                  key={script.id}
                  onClick={() => handleSelectScript(script)}
                  className={`border rounded-md p-4 cursor-pointer transition-colors ${
                    selectedScript === script.id
                      ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-300'
                      : 'hover:bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-start">
                    <div className="mr-3 mt-1">
                      {getScriptIcon(script.language)}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900">{script.name}</h4>
                      {script.description && (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 line-clamp-2">{script.description}</p>
                      )}
                      <div className="mt-2 flex items-center text-xs text-gray-500 dark:text-gray-400">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-gray-100">
                          {script.language || 'javascript'}
                        </span>
                        {script.category && (
                          <span className="ml-2 inline-block px-2 py-0.5 rounded-full bg-gray-100">
                            {script.category}
                          </span>
                        )}
                      </div>
                    </div>
                    {selectedScript === script.id && (
                      <div className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-500 text-white">
                        <Check size={14} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="btn-secondary mr-3"
          >
            {translate('componentProps.common.cancel', 'Cancel')}
          </button>
          <button
            onClick={handleConfirmSelection}
            disabled={!selectedScript}
            className="btn-primary disabled:bg-gray-300"
          >
            {translate('componentProps.workflow.scriptSelect.select', 'Select Script')}
          </button>
        </div>
      </DialogShell>
  );
};

export default ScriptSelectionModal;
