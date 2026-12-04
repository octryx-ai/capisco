import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, Edit, Trash2, RefreshCw, AlertCircle } from 'lucide-react';
import GroupDialog from './GroupDialog'; // Will be created
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal'; // Assuming this exists
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { PageHeader } from '../../ui';
import '../../ui/capisco-tables.css';

const GroupManagement = () => {
  // Safely destructure with default empty object
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [groups, setGroups] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Only call setActiveMenu if it exists
  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('groups');
    }
  }, [setActiveMenu]);

  // Dialog/Modal state
  const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState(null); // null for create, ID for edit
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState(null);

  const API_URL = `${getBackendUrl()}/api/groups`;

  const fetchGroups = useCallback(
    async (currentSearchTerm = searchTerm) => {
      setIsLoading(true);
      setError(null);
      const url = new URL(API_URL);
      if (currentSearchTerm) {
        url.searchParams.append('search', currentSearchTerm);
      }

      try {
        const response = await fetch(url.toString(), { headers: getApiHeaders() });
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        setGroups(data);
      } catch (err) {
        console.error('Error fetching groups:', err);
        setError(translate('error.loading.groups', 'Error loading groups.'));
        toast.error(translate('error.loading.groups', 'Error loading groups.'));
        setGroups([]); // Clear groups on error
      } finally {
        setIsLoading(false);
      }
    },
    [API_URL, getApiHeaders, searchTerm, translate]
  ); // Include searchTerm and translate dependency

  useEffect(() => {
    fetchGroups(); // Initial fetch
  }, [fetchGroups]);

  // Debounced search handler
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchGroups(searchTerm);
    }, 500); // Debounce time: 500ms

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm, fetchGroups]);

  const handleAddGroup = () => {
    setSelectedGroupId(null);
    setIsGroupDialogOpen(true);
  };

  const handleEditGroup = group => {
    setSelectedGroupId(group.id);
    setIsGroupDialogOpen(true);
  };

  const handleDeleteGroup = group => {
    setGroupToDelete(group);
    setIsDeleteModalOpen(true);
  };

  const handleCloseGroupDialog = (shouldRefresh = false) => {
    setIsGroupDialogOpen(false);
    setSelectedGroupId(null);
    if (shouldRefresh) {
      fetchGroups();
    }
  };

  const confirmDeleteGroup = async () => {
    if (!groupToDelete) return;
    setIsLoading(true); // Use main loading or modal specific
    try {
      const response = await fetch(`${API_URL}/${groupToDelete.id}`, {
        method: 'DELETE',
        headers: getApiHeaders(false) // No content type needed
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast.success(translate('success.group.deleted', 'Group deleted successfully!'));
      setIsDeleteModalOpen(false);
      setGroupToDelete(null);
      fetchGroups(); // Refresh list
    } catch (err) {
      console.error('Error deleting group:', err);
      toast.error(`${translate('error.deleting.group', 'Error deleting group')}: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={translate('componentProps.group.titel', 'Group Management')}
        description="Organize users into tenant-scoped groups with assigned roles and dataset access."
        count={isLoading && !groups.length ? undefined : groups.length}
        search={{
          value: searchTerm,
          onChange: setSearchTerm,
          placeholder: translate('componentProps.group.search', 'Search groups...')
        }}
      >
        <button type="button" onClick={() => fetchGroups()} disabled={isLoading} className="cx-btn" title={translate('refreshbutton', 'Refresh')}>
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} /> {translate('refreshbutton', 'Refresh')}
        </button>
        <button type="button" onClick={handleAddGroup} disabled={isLoading} className="cx-btn cx-btn--primary">
          <Plus size={13} /> {translate('componentProps.group.addgroupButton', 'Add Group')}
        </button>
      </PageHeader>

      {/* Error Display */}
      {error && !isLoading && (
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Group Table */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table admin-directory-table">
            <colgroup>
              <col style={{ width: '24%' }} />
              <col style={{ width: '28%' }} />
              <col style={{ width: '19%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '88px' }} />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentProps.group.table.name', 'Name')}</th>
                <th scope="col">{translate('componentProps.group.table.description', 'Description')}</th>
                <th scope="col">{translate('componentProps.group.table.tenant', 'Tenant')}</th>
                <th scope="col">{translate('componentProps.group.table.role', 'Role')}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {translate('componentProps.group.table.member', 'Members')}
                </th>
                <th scope="col">
                  <span className="sr-only">{translate('actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !groups.length ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="6">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__text">{translate('loadingtext', 'Loading groups...')}</p>
                    </div>
                  </td>
                </tr>
              ) : !isLoading && groups.length === 0 && !error ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="6">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">{translate('nogroups', 'No groups found.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                groups.map(group => (
                  <tr key={group.id}>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleEditGroup(group)}
                        className="cx-table__name text-left max-w-full"
                        style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
                        title={group.name}
                      >
                        {group.name}
                      </button>
                    </td>
                    <td className="admin-directory-muted" title={group.description}>
                      <span className="admin-directory-truncate">{group.description || '—'}</span>
                    </td>
                    <td title={group.tenantName || ''}>
                      <span className="admin-directory-truncate">{group.tenantName || <span className="admin-directory-muted">—</span>}</span>
                    </td>
                    <td title={group.roleName || ''}>
                      {group.roleName ? (
                        <span className="cx-badge cx-badge--fit admin-directory-badge--mono">
                          <span className="cx-badge__text">{group.roleName}</span>
                        </span>
                      ) : (
                        <span className="admin-directory-muted">—</span>
                      )}
                    </td>
                    <td className="admin-directory-num" style={{ textAlign: 'right' }}>
                      {group.memberCount}
                    </td>
                    <td className="admin-directory-actions-cell">
                      <div className="cx-table__actions">
                        <button type="button" onClick={() => handleEditGroup(group)} className="cx-btn cx-btn--icon" title={translate('editbutton', 'Edit')}>
                          <Edit size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGroup(group)}
                          className="cx-btn cx-btn--icon cx-btn--danger"
                          title={translate('deletebutton', 'Delete')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Group Add/Edit Dialog */}
      {isGroupDialogOpen && (
        <GroupDialog
          isOpen={isGroupDialogOpen}
          onClose={handleCloseGroupDialog}
          groupId={selectedGroupId} // Pass ID for editing, null for creating
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && groupToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteGroup}
          title={translate('componentProps.group.delete', 'Delete Group')}
          message={`${translate('componentProps.group.deletetext', 'Are you sure you want to delete the group')} "${groupToDelete.name}"?`}
          isLoading={isLoading} // Pass loading state to disable buttons during delete
        />
      )}
    </div>
  );
};

export default GroupManagement;
