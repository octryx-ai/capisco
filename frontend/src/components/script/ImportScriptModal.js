import React, { useState, useRef } from 'react';
import { X, Upload, AlertTriangle } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { parseImportedScript, validateScriptContent } from '../../utils/scriptImportExport';
import { DialogShell } from '../ui';
import { Loading } from '../ui';

const ImportScriptModal = ({
  onClose,
  onImport,
  folders = [],
  currentFolderId = null
}) => {
  const { translate } = useDynamicTranslation('componentScript');
  const fileInputRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [scriptData, setScriptData] = useState(null);
  const [selectedFolderId, setSelectedFolderId] = useState(currentFolderId);
  const [importStep, setImportStep] = useState('select-file'); // 'select-file', 'configure', 'importing'
  
  // Handle file selection
  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    setIsUploading(true);
    setUploadError(null);
    
    try {
      // Parse the file
      const parsed = await parseImportedScript(file);
      
      // Validate script content
      const validation = validateScriptContent(parsed.content, parsed.language);
      if (!validation.valid) {
        setUploadError(validation.error);
        setIsUploading(false);
        return;
      }
      
      // Set the script data and move to next step
      setScriptData(parsed);
      setImportStep('configure');
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setIsUploading(false);
    }
  };
  
  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault();
    
    if (!scriptData) return;
    
    setImportStep('importing');
    
    // Create the final script data object
    const importData = {
      ...scriptData,
      folderId: selectedFolderId
    };
    
    // Call the parent onImport function
    onImport(importData);
  };

  return (
    <DialogShell onClose={onClose} width="32rem" labelledBy="importscriptmodal-dialog-title">
        <div className="flex justify-between items-center border-b px-6 py-4">
          <h2 id="importscriptmodal-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {translate('componentProps.script.import.title', 'Import Script')}
          </h2>
          <button 
            onClick={onClose}
            className="btn-icon"
            disabled={importStep === 'importing'}
          >
            <X size={20} />
          </button>
        </div>
        
        <div className="p-4">
          {importStep === 'select-file' && (
            <>
              <div className="mb-4">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {translate('componentProps.script.import.instructions', 'Select a script file to import (.js, .ts, or .mcscript)')}
                </p>
              </div>
              
              <div 
                className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-md px-6 pt-5 pb-6 flex flex-col items-center cursor-pointer"
                onClick={() => fileInputRef.current.click()}
              >
                <div className="mb-3 text-gray-600 dark:text-gray-300">
                  <Upload size={36} className="mx-auto" />
                </div>
                <p className="text-sm text-center text-gray-600 dark:text-gray-300">
                  {translate('componentProps.script.import.dragDrop', 'Drag and drop file here, or click to select')}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".js,.ts,.json,.mcscript"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>
              
              {isUploading && (
                <Loading />
              )}
              
              {uploadError && (
                <div className="mt-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-md p-3 flex items-start">
                  <AlertTriangle size={20} className="text-red-500 mr-2 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-red-700 dark:text-red-200">{uploadError}</div>
                </div>
              )}
            </>
          )}
          
          {importStep === 'configure' && scriptData && (
            <form onSubmit={handleSubmit}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.import.name', 'Script Name')}
                </label>
                <input
                  type="text"
                  value={scriptData.name}
                  onChange={(e) => setScriptData({...scriptData, name: e.target.value})}
                  className="input w-full"
                  required
                />
              </div>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.import.description', 'Description (Optional)')}
                </label>
                <textarea
                  value={scriptData.description}
                  onChange={(e) => setScriptData({...scriptData, description: e.target.value})}
                  className="input w-full"
                  rows={2}
                />
              </div>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.import.language', 'Language')}
                </label>
                <select
                  value="javascript"
                  onChange={() => setScriptData({...scriptData, language: 'javascript'})}
                  className="input w-full"
                  disabled
                >
                  <option value="javascript">JavaScript</option>
                </select>
              </div>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.import.folder', 'Target Folder')}
                </label>
                <select
                  value={selectedFolderId || ''}
                  onChange={(e) => setSelectedFolderId(e.target.value === '' ? null : e.target.value)}
                  className="input w-full"
                >
                  <option value="">
                    {translate('componentProps.script.import.noFolder', '-- Root (No Folder) --')}
                  </option>
                  {folders.map(folder => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </div>
              
              <div className="mt-6 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-md p-3 flex items-start">
                <div className="text-sm text-blue-700 dark:text-blue-200">
                  <p className="font-medium mb-1">
                    {translate('componentProps.script.import.preview', 'Script Preview')}
                  </p>
                  <p className="text-xs">
                    {scriptData.content.length > 200
                      ? `${scriptData.content.substring(0, 200)}...`
                      : scriptData.content}
                  </p>
                </div>
              </div>
            </form>
          )}
          
          {importStep === 'importing' && (
            <Loading />
          )}
        </div>
        
        <div className="border-t px-4 py-3 flex justify-end space-x-2">
          {importStep !== 'importing' && (
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
            >
              {translate('componentProps.common.cancel', 'Cancel')}
            </button>
          )}
          
          {importStep === 'configure' && (
            <button
              type="button"
              onClick={handleSubmit}
              className="btn-primary"
            >
              {translate('componentProps.script.import.import', 'Import Script')}
            </button>
          )}
        </div>
      </DialogShell>
  );
};

export default ImportScriptModal;
