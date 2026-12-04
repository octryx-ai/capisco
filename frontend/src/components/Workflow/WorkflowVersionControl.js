import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, CheckCircle, History, Star, Clock, Upload, Check, RotateCcw } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'react-toastify';
import WorkflowService from '../../services/WorkflowService';
import { DialogShell } from '../ui';

const WorkflowVersionControl = ({ workflowId, currentVersion, draftVersion, onClose, onVersionSelect }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [versions, setVersions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [activatingVersionId, setActivatingVersionId] = useState(null);
  const [restoringVersionId, setRestoringVersionId] = useState(null);

  // Create a service instance that stays consistent
  const workflowService = useRef(new WorkflowService(getBackendUrl, getApiHeaders)).current;


  // Load workflow versions on mount
  useEffect(() => {
    const fetchVersions = async () => {
      if (!workflowId) {
        console.error('No workflow ID provided!');
        return;
      }

      setIsLoading(true);
      setLoadError(false);
      try {
        // Try to get real data from the API
        const versionsData = await workflowService.getWorkflowVersions(workflowId);

        // Process versions to ensure flags are set correctly
        const processedVersions = Array.isArray(versionsData)
          ? versionsData.map(version => ({
              ...version,
              isActive: version.version === currentVersion,
              isDraft: version.version === draftVersion
            }))
          : [];

        setVersions(processedVersions);
      } catch (err) {
        console.error('Error fetching workflow versions:', err);
        toast.error(translate('componentProps.workflow.version.error.loading', 'Failed to load workflow versions.'));

        // No invented versions: the list stays empty and the dialog says that loading failed.
        setVersions([]);
        setLoadError(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchVersions();
  }, [workflowId, currentVersion, draftVersion, translate, workflowService]);

  // Handle publishing a draft version
  const handlePublish = async () => {
    if (!draftVersion) return;

    setIsPublishing(true);
    try {
      // Use the ref to access the service
      await workflowService.publishDraft(workflowId);

      toast.success(
        translate('componentProps.workflow.version.publishSuccess', 'Draft successfully published as version {version}').replace('{version}', draftVersion)
      );

      // Close and let parent component refresh
      onClose();
    } catch (err) {
      console.error('Error publishing workflow:', err);
      toast.error(translate('componentProps.workflow.version.error.publishing', 'Failed to publish workflow version.'));
    } finally {
      setIsPublishing(false);
    }
  };

  // Handle selecting a version to view
  const handleSelectVersion = version => {
    setSelectedVersion(version);
    if (onVersionSelect) {
      onVersionSelect(version);
    }
  };

  // Handle activating a specific version
  const handleActivateVersion = async version => {
    // Cannot activate draft directly
    if (version.isDraft) {
      toast.error(translate('componentProps.workflow.version.cannotActivateDraft', 'Cannot activate draft version. Please publish it first.'));
      return;
    }

    setActivatingVersionId(version.version);

    try {
      await workflowService.activateWorkflowVersion(workflowId, version.version);

      // Update the local state
      setVersions(prevVersions =>
        prevVersions.map(v => ({
          ...v,
          isActive: v.version === version.version && !v.isDraft
        }))
      );

      toast.success(
        translate('componentProps.workflow.version.activateSuccess', 'Version {version} activated successfully').replace('{version}', version.version)
      );
    } catch (error) {
      console.error('Error activating workflow version:', error);
      toast.error(translate('componentProps.workflow.version.error.activating', 'Failed to activate workflow version.'));
    } finally {
      setActivatingVersionId(null);
    }
  };

  // Handle restoring a version to draft
  const handleRestoreVersion = async version => {
    // Only non-draft versions can be restored
    if (version.isDraft) {
      toast.error(translate('componentProps.workflow.version.cannotRestoreDraft', 'Cannot restore a draft version.'));
      return;
    }

    setRestoringVersionId(version.version);

    try {
      await workflowService.restoreWorkflowVersion(workflowId, version.version);

      toast.success(translate('componentProps.workflow.version.restoreSuccess', 'Version {version} restored as draft').replace('{version}', version.version));

      // Close modal, which will trigger a refresh when reopened
      onClose();
    } catch (error) {
      console.error('Error restoring workflow version:', error);
      toast.error(translate('componentProps.workflow.version.error.restoring', 'Failed to restore workflow version.'));
    } finally {
      setRestoringVersionId(null);
    }
  };

  // Format date in a readable way
  const formatDate = dateString => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
    } catch (e) {
      return dateString || 'Unknown date';
    }
  };

  return (
    <DialogShell onClose={onClose} width="72rem" labelledBy="workflowversioncontrol-dialog-title">
      <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
        <h2 id="workflowversioncontrol-dialog-title" className="text-base font-semibold text-gray-900 flex items-center">
          <History size={20} className="mr-2" />
          {translate('componentProps.workflow.version.title', 'Workflow Version History')}
        </h2>
        <button onClick={onClose} className="btn-icon">
          <X size={20} />
        </button>
      </div>

      {/* Content */}
      <div className="p-4 border-b border-gray-200">
        <div className="text-sm text-gray-600">
          <p>{translate('componentProps.workflow.version.info', 'Workflow versions are incremented on publish. You can view or restore previous versions.')}</p>

          {/* Draft notice if applicable */}
          {draftVersion && (
            <div className="mt-2 bg-blue-50 p-3 rounded-md border border-blue-200 flex items-center">
              <Clock size={16} className="mr-2 text-blue-500 flex-shrink-0" />
              <span>
                {translate(
                  'componentProps.workflow.version.draftNotice',
                  'You have an unpublished draft (version {version}). Publish it to make it available for execution.'
                ).replace('{version}', draftVersion)}
              </span>
              <button onClick={handlePublish} disabled={isPublishing} className="ml-auto btn-primary btn-sm flex items-center disabled:opacity-50">
                <Upload size={14} className="mr-1" />
                {isPublishing
                  ? translate('componentProps.workflow.version.publishing', 'Publishing...')
                  : translate('componentProps.workflow.version.publish', 'Publish')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Version Table */}
      <div className="overflow-y-auto flex-1 p-2">
        {isLoading ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            {translate('componentProps.workflow.version.loading', 'Loading workflow versions...')}
          </div>
        ) : loadError ? (
          <div role="alert" className="text-center py-8 text-red-700">
            {translate('componentProps.workflow.version.error.loading', 'Failed to load workflow versions.')}
          </div>
        ) : versions.length === 0 ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            {translate('componentProps.workflow.version.noVersions', 'No workflow versions found.')}
          </div>
        ) : (
          <table className="min-w-full">
            <thead>
              <tr className="bg-gray-50">
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.version', 'Version')}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.status', 'Status')}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.created', 'Created')}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.by', 'By')}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.changes', 'Changes')}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-right text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {translate('componentProps.workflow.version.table.actions', 'Actions')}
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {versions.map(version => (
                <tr
                  key={`${version.version}-${version.isDraft ? 'draft' : 'published'}`}
                  className={`${version.isActive ? 'bg-green-50' : version.isDraft ? 'bg-yellow-50' : ''}`}
                >
                  {/* Version data cells... */}
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="flex items-center">
                      <span className="font-medium">{version.version}</span>
                      {version.isDraft && (
                        <span className="ml-2 badge badge-warning">
                          <Clock size={12} className="mr-1" />
                          {translate('componentProps.workflow.version.draft', 'Draft')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {version.isActive ? (
                      <span className="badge badge-success">
                        <Star size={12} className="mr-1" />
                        {translate('componentProps.workflow.version.active', 'Active')}
                      </span>
                    ) : version.isDraft ? (
                      <span className="badge badge-warning">
                        <Clock size={12} className="mr-1" />
                        {translate('componentProps.workflow.version.unpublished', 'Unpublished')}
                      </span>
                    ) : (
                      <span className="badge badge-neutral">{translate('componentProps.workflow.version.inactive', 'Inactive')}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{formatDate(version.createdAt)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{version.createdBy || 'Unknown'}</td>
                  <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">
                    <div className="max-w-xs truncate">{version.changes || 'No description'}</div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end space-x-3">
                      {/* View/Edit Button */}
                      <button onClick={() => handleSelectVersion(version)} className="btn-link">
                        {version.isDraft
                          ? translate('componentProps.workflow.version.action.editDraft', 'Edit Draft')
                          : translate('componentProps.workflow.version.action.view', 'View')}
                      </button>

                      {/* Restore Button - for non-draft versions */}
                      {!version.isDraft && (
                        <button onClick={() => handleRestoreVersion(version)} disabled={restoringVersionId === version.version} className="btn-link">
                          {restoringVersionId === version.version ? (
                            <span className="flex items-center">
                              <svg className="animate-spin -ml-1 mr-1 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                            </span>
                          ) : (
                            <span className="flex items-center">
                              <RotateCcw size={14} className="mr-1" />
                              {translate('componentProps.workflow.version.action.restore', 'Restore')}
                            </span>
                          )}
                        </button>
                      )}

                      {/* Activate Button - only show for inactive published versions */}
                      {!version.isDraft && !version.isActive && (
                        <button onClick={() => handleActivateVersion(version)} disabled={activatingVersionId === version.version} className="btn-link">
                          {activatingVersionId === version.version ? (
                            <span className="flex items-center">
                              <svg className="animate-spin -ml-1 mr-1 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                            </span>
                          ) : (
                            <span className="flex items-center">
                              <Check size={14} className="mr-1" />
                              {translate('componentProps.workflow.version.action.activate', 'Activate')}
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </DialogShell>
  );
};

export default WorkflowVersionControl;
