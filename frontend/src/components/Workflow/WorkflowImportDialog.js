import React from 'react';
import { RefreshCw, Upload, FileUp } from 'lucide-react';
import { DialogShell } from '../ui';

/** Dialog to pick a workflow JSON file and import it. */
const WorkflowImportDialog = ({ importFile, isImporting, onFileChange, onImport, onClose, translate }) => (
  <DialogShell onClose={onClose} width="28rem" labelledBy="workflowmanagement-dialog-title">
    <div className="p-6">
      <h2 id="workflowmanagement-dialog-title" className="text-base font-semibold text-gray-900 mb-4">
        {translate('componentProps.workflow.import.title', 'Import Workflow')}
      </h2>

      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        {translate('componentProps.workflow.import.description', 'Select a workflow JSON file to import. The file should contain a valid workflow definition.')}
      </p>

      <div className="mb-4">
        <label className="block border-2 border-dashed border-gray-300 rounded-md p-4 text-center cursor-pointer hover:border-gray-400">
          <div className="flex flex-col items-center">
            <Upload size={24} className="text-gray-400 mb-2" />
            {importFile ? (
              <span className="text-sm font-medium text-gray-900">{importFile.name}</span>
            ) : (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {translate('componentProps.workflow.import.selectFile', 'Click to select a workflow file')}
              </span>
            )}
          </div>
          <input type="file" accept=".json" onChange={onFileChange} className="hidden" />
        </label>
      </div>

      <div className="flex justify-end space-x-2 mt-6">
        <button onClick={onClose} className="btn-secondary">
          {translate('cancelbutton', 'Cancel')}
        </button>
        <button onClick={onImport} disabled={!importFile || isImporting} className="btn-primary">
          {isImporting ? (
            <>
              <RefreshCw size={16} className="mr-2 animate-spin" />
              {translate('componentProps.workflow.import.importing', 'Importing...')}
            </>
          ) : (
            <>
              <FileUp size={16} className="mr-2" />
              {translate('componentProps.workflow.import.importButton', 'Import')}
            </>
          )}
        </button>
      </div>
    </div>
  </DialogShell>
);

export default WorkflowImportDialog;
