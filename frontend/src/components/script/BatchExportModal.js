import React, { useState, useEffect } from 'react';
import { X, Save, Search, FolderOpen, FileCode, ChevronRight, ChevronDown } from 'lucide-react';
import { RiJavascriptLine } from "react-icons/ri";
import { TbBrandTypescript } from "react-icons/tb";
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { DialogShell } from '../ui';

// Helper function to get the appropriate icon based on language
const getScriptIcon = (language) => {
  switch (language?.toLowerCase()) {
    case 'javascript':
      return <RiJavascriptLine className="text-yellow-500" size={16} />;
    case 'typescript':
      return <TbBrandTypescript className="text-blue-500" size={16} />;
    default:
      return <FileCode size={16} className="text-blue-500" />;
  }
};

const BatchExportModal = ({
  onClose,
  onExport,
  scripts = [],
  folders = [],
}) => {
  const { translate } = useDynamicTranslation('componentScript');
  const [selectedScripts, setSelectedScripts] = useState([]);
  const [expandedFolders, setExpandedFolders] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectAll, setSelectAll] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  
  // Initialize expanded state for root folders
  useEffect(() => {
    const rootFolders = folders.filter(folder => !folder.parentId);
    const expanded = {};
    
    rootFolders.forEach(folder => {
      expanded[folder.id] = true;
    });
    
    setExpandedFolders(expanded);
  }, [folders]);
  
  // Handle search input change
  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };
  
  // Toggle selection of a script
  const toggleScriptSelection = (scriptId) => {
    setSelectedScripts(prev => {
      if (prev.includes(scriptId)) {
        return prev.filter(id => id !== scriptId);
      } else {
        return [...prev, scriptId];
      }
    });
  };
  
  // Toggle expansion of a folder
  const toggleFolder = (folderId) => {
    setExpandedFolders(prev => ({
      ...prev,
      [folderId]: !prev[folderId]
    }));
  };
  
  // Select or deselect all scripts
  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedScripts([]);
    } else {
      setSelectedScripts(filteredScripts.map(script => script.id));
    }
    setSelectAll(!selectAll);
  };
  
  // Select or deselect all scripts in a folder
  const handleSelectFolder = (folder, isSelected) => {
    const scriptsInFolder = getAllScriptsInFolder(folder);
    const scriptIds = scriptsInFolder.map(script => script.id);
    
    if (isSelected) {
      // Remove these scripts from selection
      setSelectedScripts(prev => prev.filter(id => !scriptIds.includes(id)));
    } else {
      // Add these scripts to selection, avoiding duplicates
      setSelectedScripts(prev => {
        const newSelection = [...prev];
        scriptIds.forEach(id => {
          if (!newSelection.includes(id)) {
            newSelection.push(id);
          }
        });
        return newSelection;
      });
    }
  };
  
  // Get all scripts in a folder and its subfolders
  const getAllScriptsInFolder = (folder) => {
    let result = [...scripts.filter(script => script.folderId === folder.id)];
    
    // Recursively get scripts from subfolders
    const childFolders = folders.filter(f => f.parentId === folder.id);
    for (const childFolder of childFolders) {
      result = [...result, ...getAllScriptsInFolder(childFolder)];
    }
    
    return result;
  };
  
  // Build folder hierarchy
  const buildFolderTree = (parentId = null) => {
    return folders
      .filter(folder => folder.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(folder => ({
        ...folder,
        children: buildFolderTree(folder.id),
        scripts: scripts.filter(script => script.folderId === folder.id)
          .sort((a, b) => a.name.localeCompare(b.name))
      }));
  };
  
  // Filter scripts based on search query
  const filteredScripts = searchQuery.trim()
    ? scripts.filter(script => 
        script.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        script.description?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : scripts;
  
  // Build the folder tree
  const folderTree = buildFolderTree();
  
  // Handle export button click
  const handleExport = async () => {
    if (selectedScripts.length === 0) return;
    
    setIsExporting(true);
    
    try {
      // Get full script objects for the selected IDs
      const scriptsToExport = selectedScripts.map(
        scriptId => scripts.find(s => s.id === scriptId)
      ).filter(Boolean);
      
      await onExport(scriptsToExport, folders);
      
      // Close the modal on success
      onClose();
    } catch (error) {
      console.error('Error during batch export:', error);
      // Error handling would be done in the parent component
    } finally {
      setIsExporting(false);
    }
  };
  
  // Check if all scripts in a folder are selected
  const isFolderSelected = (folder) => {
    const scriptsInFolder = getAllScriptsInFolder(folder);
    return scriptsInFolder.length > 0 && scriptsInFolder.every(script => 
      selectedScripts.includes(script.id)
    );
  };
  
  // Check if some scripts in a folder are selected
  const isFolderPartiallySelected = (folder) => {
    const scriptsInFolder = getAllScriptsInFolder(folder);
    return scriptsInFolder.some(script => selectedScripts.includes(script.id)) && 
           !scriptsInFolder.every(script => selectedScripts.includes(script.id));
  };
  
  // Render a script item
  const renderScript = (script) => {
    const isMatched = searchQuery.trim()
      ? script.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        script.description?.toLowerCase().includes(searchQuery.toLowerCase())
      : true;
      
    if (!isMatched) return null;
    
    return (
      <div 
        key={script.id}
        className="flex items-center py-1 px-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
      >
        <input
          type="checkbox"
          checked={selectedScripts.includes(script.id)}
          onChange={() => toggleScriptSelection(script.id)}
          className="mr-2"
        />
        <span className="mr-1">
          {getScriptIcon(script.language)}
        </span>
        <span className="text-sm">{script.name}</span>
        <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">
          {script.language === 'typescript' ? '.ts' : '.js'}
        </span>
      </div>
    );
  };
  
  // Recursively render a folder and its contents
  const renderFolder = (folder) => {
    // If we're searching, check if any scripts in this folder or its subfolders match
    if (searchQuery.trim()) {
      const hasMatchingScripts = folder.scripts.some(script => 
        script.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        script.description?.toLowerCase().includes(searchQuery.toLowerCase())
      );
      
      const hasMatchingSubfolders = folder.children.some(subFolder => {
        const subFolderWithScripts = {
          ...subFolder,
          scripts: scripts.filter(s => s.folderId === subFolder.id),
          children: folders.filter(f => f.parentId === subFolder.id)
        };
        return hasScriptMatches(subFolderWithScripts);
      });
      
      if (!hasMatchingScripts && !hasMatchingSubfolders) {
        return null;
      }
    }
    
    const isExpanded = expandedFolders[folder.id];
    const isFullySelected = isFolderSelected(folder);
    const isPartiallySelected = isFolderPartiallySelected(folder);
    
    return (
      <div key={folder.id} className="select-none">
        <div 
          className="flex items-center py-1 px-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
        >
          <div className="mr-2">
            <input
              type="checkbox"
              checked={isFullySelected}
              ref={input => {
                if (input) {
                  input.indeterminate = isPartiallySelected && !isFullySelected;
                }
              }}
              onChange={() => handleSelectFolder(folder, isFullySelected)}
              className="mr-1"
            />
          </div>
          <div 
            className="flex items-center flex-grow"
            onClick={() => toggleFolder(folder.id)}
          >
            <span className="mr-1 text-gray-500 dark:text-gray-400">
              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </span>
            <span className="mr-1 text-yellow-600 dark:text-yellow-300">
              <FolderOpen size={16} />
            </span>
            <span className="text-sm">{folder.name}</span>
          </div>
        </div>
        
        {isExpanded && (
          <div className="pl-6">
            {/* Render folder children */}
            {folder.children.map(child => renderFolder(child))}
            
            {/* Render scripts in this folder */}
            {folder.scripts.map(script => renderScript(script))}
          </div>
        )}
      </div>
    );
  };
  
  // Helper function to check if a folder has scripts that match the search
  const hasScriptMatches = (folder) => {
    if (!searchQuery.trim()) return true;
    
    const directMatches = folder.scripts.some(script => 
      script.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      script.description?.toLowerCase().includes(searchQuery.toLowerCase())
    );
    
    if (directMatches) return true;
    
    return folder.children.some(subFolder => {
      const subFolderWithScripts = {
        ...subFolder,
        scripts: scripts.filter(s => s.folderId === subFolder.id),
        children: folders.filter(f => f.parentId === subFolder.id)
      };
      return hasScriptMatches(subFolderWithScripts);
    });
  };

  return (
    <DialogShell onClose={onClose} width="56rem" labelledBy="batchexportmodal-dialog-title">
        <div className="flex justify-between items-center border-b px-6 py-4">
          <h2 id="batchexportmodal-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {translate('componentProps.script.batchExport.title', 'Export Scripts')}
          </h2>
          <button 
            onClick={onClose}
            className="btn-icon"
            disabled={isExporting}
          >
            <X size={20} />
          </button>
        </div>
        
        <div className="flex items-center border-b px-4 py-2 bg-gray-50 dark:bg-gray-900">
          <div className="flex items-center border rounded-md px-2 py-1 bg-white dark:bg-gray-800 flex-grow mr-4">
            <Search size={18} className="text-gray-400 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder={translate('componentProps.script.batchExport.search', 'Search scripts...')}
              className="border-none outline-none flex-grow text-sm"
            />
          </div>
          
          <div className="flex items-center">
            <input
              type="checkbox"
              id="select-all"
              checked={selectAll}
              onChange={handleSelectAll}
              className="mr-2"
            />
            <label htmlFor="select-all" className="text-sm cursor-pointer">
              {translate('componentProps.script.batchExport.selectAll', 'Select All')}
            </label>
          </div>
        </div>
        
        <div className="p-4 flex-grow overflow-y-auto">
          <div className="mb-2 text-sm text-gray-600 dark:text-gray-300 flex justify-between items-center">
            <span>
              {translate('componentProps.script.batchExport.selectScripts', 'Select scripts to export:')}
              <span className="ml-2 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 text-xs font-medium px-2 py-0.5 rounded">
                {selectedScripts.length} {translate('componentProps.script.batchExport.selected', 'selected')}
              </span>
            </span>
            
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {translate('componentProps.script.batchExport.folderStructure', 'Folder structure will be preserved in export')}
            </span>
          </div>
          
          <div className="border rounded bg-white dark:bg-gray-800">
            {/* Root folders */}
            {folderTree.map(folder => renderFolder(folder))}
            
            {/* Scripts not in any folder */}
            {scripts
              .filter(script => !script.folderId)
              .map(script => renderScript(script))}
              
            {filteredScripts.length === 0 && (
              <div className="p-4 text-center text-gray-500 dark:text-gray-400">
                {translate('componentProps.script.batchExport.noScriptsFound', 'No matching scripts found')}
              </div>
            )}
          </div>
        </div>
        
        <div className="border-t px-4 py-3 flex justify-end space-x-2 bg-gray-50 dark:bg-gray-900">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="btn-secondary"
          >
            {translate('componentProps.common.cancel', 'Cancel')}
          </button>
          
          <button
            type="button"
            onClick={handleExport}
            disabled={selectedScripts.length === 0 || isExporting}
            className="btn-primary"
          >
            {isExporting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                {translate('componentProps.script.batchExport.exporting', 'Exporting...')}
              </>
            ) : (
              <>
                <Save size={16} className="mr-2" />
                {translate('componentProps.script.batchExport.export', 'Export Selected')}
              </>
            )}
          </button>
        </div>
      </DialogShell>
  );
};

export default BatchExportModal;
