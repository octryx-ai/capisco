import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, RefreshCw, AlertCircle, FileUp, Zap, CheckSquare, Search } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import DeleteConfirmationModal from '../common/DeleteConfirmationModal';
import WorkflowService from '../../services/WorkflowService';
import { filterWorkflows, buildWorkflowExport, workflowExportFileName } from './workflowListModel';
import WorkflowListRow from './WorkflowListRow';
import WorkflowImportDialog from './WorkflowImportDialog';
import useBuilderWorkspace from '../WorkspaceOwnership/useBuilderWorkspace';
import BuilderWorkspaceLabel from '../WorkspaceOwnership/BuilderWorkspaceLabel';
import OwnedGroups from '../WorkspaceOwnership/OwnedGroups';
import OwnerBadge from '../WorkspaceOwnership/OwnerBadge';
import './workflowStudio.css';

const WorkflowManagement = () => {
  // The outlet context is missing when the page is rendered outside the main layout.
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation('componentWorkflow');

  const workflowService = new WorkflowService(getBackendUrl, getApiHeaders);
  const builder = useBuilderWorkspace();

  const [workflows, setWorkflows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [workflowToDelete, setWorkflowToDelete] = useState(null);
  const [exportingWorkflowId, setExportingWorkflowId] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredWorkflows = useMemo(
    () => filterWorkflows(workflows, searchQuery, statusFilter),
    [workflows, searchQuery, statusFilter]
  );

  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('workflows');
    }
    if (!builder.loading) fetchWorkflows();
  }, [setActiveMenu, builder.loading, builder.workspaceId]);

  const fetchWorkflows = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await workflowService.getAllWorkflows(builder.workspaceId);
      setWorkflows(data);
    } catch (err) {
      console.error("Error fetching workflows:", err);
      setError(translate('componentProps.workflow.error.loading', 'Failed to load workflows.'));
      toast.error(translate('componentProps.workflow.error.loading', 'Failed to load workflows.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleStatusToggle = async (id, currentStatus) => {
    try {
      // Optimistic update; reverted by reloading the list on error.
      setWorkflows(prev => prev.map(wf =>
        wf.id === id ? {...wf, active: !currentStatus} : wf
      ));
      await workflowService.toggleWorkflowStatus(id);
      const statusMessage = !currentStatus
        ? translate('componentProps.workflow.status.activated', 'Workflow activated.')
        : translate('componentProps.workflow.status.deactivated', 'Workflow deactivated.');
      toast.success(statusMessage);
    } catch (err) {
      console.error("Error toggling workflow status:", err);
      toast.error(translate('componentProps.workflow.error.statusToggle', 'Failed to update workflow status.'));
      fetchWorkflows();
    }
  };

  const handleDeleteClick = (workflow) => {
    setWorkflowToDelete(workflow);
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteWorkflow = async () => {
    if (!workflowToDelete) return;

    setIsLoading(true);
    try {
      await workflowService.deleteWorkflow(workflowToDelete.id);
      setWorkflows(prev => prev.filter(wf => wf.id !== workflowToDelete.id));
      toast.success(translate('componentProps.workflow.deleteSuccess', 'Workflow deleted successfully.'));
      setIsDeleteModalOpen(false);
      setWorkflowToDelete(null);
    } catch (err) {
      console.error("Error deleting workflow:", err);
      toast.error(translate('componentProps.workflow.error.delete', 'Error deleting workflow: {message}')
        .replace('{message}', err.response?.data?.message || err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportWorkflow = async (workflow) => {
    try {
      setExportingWorkflowId(workflow.id);
      const workflowDetails = await workflowService.exportWorkflow(workflow.id);
      const exportData = buildWorkflowExport(
        workflow, workflowDetails, new Date().toISOString(), window.location.hostname);
      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });

      const downloadLink = document.createElement('a');
      downloadLink.href = URL.createObjectURL(blob);
      downloadLink.download = workflowExportFileName(workflow.name);
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);

      toast.success(translate('componentProps.workflow.exportSuccess', 'Workflow exported successfully'));
    } catch (err) {
      console.error("Error exporting workflow:", err);
      toast.error(translate('componentProps.workflow.error.export', 'Failed to export workflow.'));
    } finally {
      setExportingWorkflowId(null);
    }
  };

  const openImportModal = () => {
    setIsImportModalOpen(true);
    setImportFile(null);
  };

  const handleFileChange = (event) => {
    if (event.target.files && event.target.files[0]) {
      setImportFile(event.target.files[0]);
    }
  };

  const handleImportWorkflow = async () => {
    if (!importFile) {
      toast.error(translate('componentProps.workflow.error.importNoFile', 'Please select a file to import.'));
      return;
    }

    setIsImporting(true);
    try {
      const reader = new FileReader();
      const fileContents = await new Promise((resolve, reject) => {
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(e);
        reader.readAsText(importFile);
      });

      const workflowData = JSON.parse(fileContents);
      if (!workflowData.name || !workflowData.nodes || !workflowData.edges) {
        throw new Error(translate('componentProps.workflow.error.importInvalid', 'Invalid workflow file format.'));
      }

      await workflowService.createWorkflow({
        name: workflowData.name,
        description: workflowData.description || '',
        entryPoint: workflowData.entryPoint || 'startEvent',
        nodes: workflowData.nodes,
        edges: workflowData.edges,
        comment: `Imported on ${new Date().toLocaleString()}`
      });

      setIsImportModalOpen(false);
      fetchWorkflows();

      toast.success(translate('componentProps.workflow.importSuccess', 'Workflow imported successfully.'));
    } catch (err) {
      console.error("Error importing workflow:", err);
      toast.error(translate('componentProps.workflow.error.import', 'Failed to import workflow: {message}')
        .replace('{message}', err.message));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="wf-list-page">
      <div className="wf-list-header">
        <div className="wf-list-header__left">
          <h1>{translate('componentProps.workflow.title', 'Workflow Management')}</h1>
          <span className="wf-badge">{filteredWorkflows.length}</span>
          <BuilderWorkspaceLabel picked={builder.picked} workspace={builder.pickedWorkspace} />
          <div className="wf-list-search">
            <Search size={13} aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={translate('actions.search', 'Search')}
              aria-label={translate('actions.search', 'Search')}
            />
          </div>
          <div className="wf-list-seg" role="group" aria-label={translate('componentProps.workflow.table.status', 'Status')}>
            <button type="button" aria-pressed={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
              {translate('common.all', 'All')}
            </button>
            <button type="button" aria-pressed={statusFilter === 'active'} onClick={() => setStatusFilter('active')}>
              {translate('componentProps.workflow.status.active', 'Active')}
            </button>
            <button type="button" aria-pressed={statusFilter === 'inactive'} onClick={() => setStatusFilter('inactive')}>
              {translate('componentProps.workflow.status.inactive', 'Inactive')}
            </button>
          </div>
        </div>
        <div className="wf-list-header__controls">
          <button
            type="button"
            onClick={fetchWorkflows}
            disabled={isLoading}
            className="wf-btn"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            {translate('componentProps.workflow.refreshButton', 'Refresh')}
          </button>
          <button
            type="button"
            onClick={openImportModal}
            className="wf-btn"
          >
            <FileUp size={13} />
            {translate('componentProps.workflow.importButton', 'Import')}
          </button>
          <Link to="/workflows/actions" className="wf-btn">
            <Zap size={13} /> {translate('componentProps.workflow.actionsButton', 'Action Buttons')}
          </Link>
          <Link to="/workflows/approvals" className="wf-btn">
            <CheckSquare size={13} /> {translate('componentProps.workflow.approvalsButton', 'Approvals')}
          </Link>
          <Link to="/workflows/create" className="wf-btn wf-btn--primary">
            <Plus size={13} /> {translate('componentProps.workflow.addButton', 'Add Workflow')}
          </Link>
        </div>
      </div>

      {error && (
        <div className="wf-inspector__status wf-inspector__status--error" role="alert">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      <div className="wf-table-card">
        <table className="wf-table">
          <colgroup>
            <col style={{ width: '34%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '17%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{translate('componentProps.workflow.table.name', 'Name')}</th>
              <th scope="col">{translate('componentProps.workflow.table.entryPoint', 'Entry Point')}</th>
              <th scope="col">{translate('componentProps.workflow.table.version', 'Version')}</th>
              <th scope="col">{translate('componentProps.workflow.table.status', 'Status')}</th>
              <th scope="col">{translate('componentProps.workflow.table.updated', 'Last Updated')}</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                <span className="sr-only">{translate('componentProps.workflow.table.actions', 'Actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: 'var(--apb-muted)' }}>
                  {translate('componentProps.workflow.loading', 'Loading workflows...')}
                </td>
              </tr>
            ) : filteredWorkflows.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: 'var(--apb-muted)' }}>
                  {translate('componentProps.workflow.noFound', 'No workflows found.')}
                </td>
              </tr>
            ) : (
              <OwnedGroups items={filteredWorkflows} picked={builder.picked} colSpan={6} render={(workflow) => (
                <WorkflowListRow
                  key={workflow.id}
                  workflow={workflow}
                  isExporting={exportingWorkflowId === workflow.id}
                  onToggleStatus={handleStatusToggle}
                  onExport={handleExportWorkflow}
                  onDelete={handleDeleteClick}
                  translate={translate}
                  owner={<OwnerBadge item={workflow} kind="workflow" workspaces={builder.workspaces} admin={builder.admin}
                    onChanged={fetchWorkflows} />}
                />
              )} />
            )}
          </tbody>
        </table>
      </div>

      {isDeleteModalOpen && workflowToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteWorkflow}
          title={translate('componentProps.workflow.deleteTitle', 'Delete Workflow')}
          message={translate('componentProps.workflow.deleteMessage', 'Are you sure you want to delete the workflow "{name}"? This action cannot be undone.')
            .replace('{name}', workflowToDelete.name)}
          isLoading={isLoading}
        />
      )}

      {isImportModalOpen && (
        <WorkflowImportDialog
          importFile={importFile}
          isImporting={isImporting}
          onFileChange={handleFileChange}
          onImport={handleImportWorkflow}
          onClose={() => setIsImportModalOpen(false)}
          translate={translate}
        />
      )}
    </div>
  );
};

export default WorkflowManagement;
