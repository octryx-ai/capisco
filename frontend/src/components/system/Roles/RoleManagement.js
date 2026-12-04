import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, Edit, Trash2, RefreshCw, AlertCircle } from 'lucide-react';
import RoleDialog from './RoleDialog';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { PageHeader } from '../../ui';
import '../../ui/capisco-tables.css';

const RoleManagement = () => {
  const { getBackendUrl, getApiHeaders, setActiveMenu } = useAuth();
  const { translate } = useDynamicTranslation();
  const [roles, setRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Dialog/Modal state
  const [isRoleDialogOpen, setIsRoleDialogOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState(null); // null for create, ID for edit
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState(null);

  const API_URL = `${getBackendUrl()}/api/app-roles`;

  useEffect(() => {
    if (setActiveMenu) setActiveMenu('roles'); // Assuming 'roles' is the key for the sidebar
  }, [setActiveMenu]);

  const fetchRoles = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(API_URL, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setRoles(data);
    } catch (err) {
      console.error('Error fetching roles:', err);
      setError(translate('componentRole.errorLoading', 'Error loading application roles.'));
      toast.error(translate('componentRole.errorLoading', 'Error loading application roles.'));
      setRoles([]);
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getApiHeaders, translate]);

  useEffect(() => {
    fetchRoles(); // Initial fetch
  }, [fetchRoles]);

  const handleAddRole = () => {
    setSelectedRoleId(null);
    setIsRoleDialogOpen(true);
  };

  const handleEditRole = role => {
    setSelectedRoleId(role.id);
    setIsRoleDialogOpen(true);
  };

  const handleDeleteRole = role => {
    setRoleToDelete(role);
    setIsDeleteModalOpen(true);
  };

  const handleCloseRoleDialog = (shouldRefresh = false) => {
    setIsRoleDialogOpen(false);
    setSelectedRoleId(null);
    if (shouldRefresh) {
      fetchRoles();
    }
  };

  const confirmDeleteRole = async () => {
    if (!roleToDelete) return;
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/${roleToDelete.id}`, {
        method: 'DELETE',
        headers: getApiHeaders(false)
      });

      if (!response.ok) {
        const errorText = await response.text(); // Get potential error message from backend
        throw new Error(errorText || `HTTP error! status: ${response.status}`);
      }

      toast.success(translate('componentRole.saveSuccess', 'Role {operation} successfully!').replace('{operation}', 'deleted'));
      setIsDeleteModalOpen(false);
      setRoleToDelete(null);
      fetchRoles(); // Refresh list
    } catch (err) {
      console.error('Error deleting role:', err);
      toast.error(translate('componentRole.saveError', 'Error: {message}').replace('{message}', err.message));
      // Optionally keep modal open on specific errors like 409 Conflict
      if (!err.message.includes('currently assigned')) {
        setIsDeleteModalOpen(false);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const query = searchTerm.trim().toLowerCase();
  const visibleRoles = query ? roles.filter(r => `${r.roleName || ''} ${r.description || ''}`.toLowerCase().includes(query)) : roles;

  return (
    <div>
      <PageHeader
        title={translate('componentRole.title', 'Application Role Management')}
        description="Define application roles and technical account permissions across workspaces."
        count={isLoading && !roles.length ? undefined : visibleRoles.length}
        search={{
          value: searchTerm,
          onChange: setSearchTerm,
          placeholder: translate('roleAdmin.search', 'Search roles...')
        }}
      >
        <button type="button" onClick={fetchRoles} disabled={isLoading} className="cx-btn" title={translate('componentRole.refreshButton', 'Refresh')}>
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} /> {translate('componentRole.refreshButton', 'Refresh')}
        </button>
        <button type="button" onClick={handleAddRole} disabled={isLoading} className="cx-btn cx-btn--primary">
          <Plus size={13} /> {translate('componentRole.addButton', 'Add Role')}
        </button>
      </PageHeader>

      {/* Error Display */}
      {error && !isLoading && (
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Role Table */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table admin-directory-table">
            <colgroup>
              <col style={{ width: '30%' }} />
              <col />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentRole.table.roleName', 'Role Name')}</th>
                <th scope="col">{translate('componentRole.table.description', 'Description')}</th>
                <th scope="col">
                  <span className="sr-only">{translate('componentRole.table.actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !roles.length ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="3">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__text">{translate('componentRole.loadingRoles', 'Loading roles...')}</p>
                    </div>
                  </td>
                </tr>
              ) : !isLoading && visibleRoles.length === 0 && !error ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="3">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">{translate('componentRole.noRolesFound', 'No application roles found.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRoles.map(role => (
                  <tr key={role.id}>
                    <td>
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleEditRole(role)}
                          className="cx-table__name text-left"
                          style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer', minWidth: 0 }}
                          title={role.roleName}
                        >
                          {role.roleName}
                        </button>
                        {role.technical && (
                          <span className="cx-badge cx-badge--warn cx-badge--sm">{translate('componentRole.technical', 'Technical account')}</span>
                        )}
                      </div>
                    </td>
                    <td className="admin-directory-muted" title={role.description || ''}>
                      <span className="admin-directory-truncate">{role.description || '—'}</span>
                    </td>
                    <td className="admin-directory-actions-cell">
                      <div className="cx-table__actions">
                        <button type="button" onClick={() => handleEditRole(role)} className="cx-btn cx-btn--icon" title={translate('common.edit', 'Edit')}>
                          <Edit size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(role)}
                          className="cx-btn cx-btn--icon cx-btn--danger"
                          title={translate('common.delete', 'Delete')}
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

      {/* Role Add/Edit Dialog */}
      {isRoleDialogOpen && <RoleDialog isOpen={isRoleDialogOpen} onClose={handleCloseRoleDialog} roleId={selectedRoleId} />}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && roleToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteRole}
          title={translate('componentRole.delete.title', 'Delete Role')}
          message={translate(
            'componentRole.delete.message',
            'Are you sure you want to delete the role "{roleName}"? This might affect group assignments.'
          ).replace('{roleName}', roleToDelete.roleName)}
          isLoading={isLoading}
        />
      )}
    </div>
  );
};

export default RoleManagement;
