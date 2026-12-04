import React, { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { DialogShell } from '../../ui';

const RoleDialog = ({ isOpen, onClose, roleId }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [isLoading, setIsLoading] = useState(false); // For save operation
  const [isFetchingData, setIsFetchingData] = useState(false); // For loading existing data
  const [formError, setFormError] = useState(null);

  // Form state
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  // Meant for a technical account, not for a person. It is here so that the
  // warning in the pick lists can be set at all.
  const [technical, setTechnical] = useState(false);

  const isEditing = roleId !== null;
  const API_URL = `${getBackendUrl()}/api/app-roles`;

  // Fetch existing role data if editing
  const fetchRoleData = useCallback(async () => {
    if (!isEditing) {
      // Reset form for creation
      setRoleName('');
      setDescription('');
      setTechnical(false);
      return;
    }
    setIsFetchingData(true);
    setFormError(null);
    try {
      const response = await fetch(`${API_URL}/${roleId}`, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setRoleName(data.roleName || '');
      setDescription(data.description || '');
      setTechnical(!!data.technical);
    } catch (err) {
      console.error('Error fetching role data:', err);
      setFormError(translate('componentRole.errorFetchingData', 'Failed to load role data.') + ' ' + err.message);
      toast.error(translate('componentRole.errorFetchingData', 'Failed to load role data.'));
      // Optionally close dialog on load error?
      // onClose(false);
    } finally {
      setIsFetchingData(false);
    }
  }, [API_URL, getApiHeaders, roleId, isEditing, translate]);

  useEffect(() => {
    if (isOpen) {
      fetchRoleData();
    }
  }, [isOpen, fetchRoleData]);

  const handleSubmit = async e => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);

    const roleData = {
      roleName: roleName,
      description: description || null, // Send null if empty
      technical: technical
    };

    const url = isEditing ? `${API_URL}/${roleId}` : API_URL;
    const method = isEditing ? 'PUT' : 'POST';
    const operation = isEditing ? 'updated' : 'created';

    try {
      const response = await fetch(url, {
        method: method,
        headers: getApiHeaders(),
        body: JSON.stringify(roleData)
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(errorData || `HTTP error! status: ${response.status}`);
      }

      toast.success(translate('componentRole.saveSuccess', 'Role {operation} successfully!').replace('{operation}', operation));
      onClose(true); // Close dialog and indicate refresh needed
    } catch (err) {
      console.error(`Error ${isEditing ? 'saving' : 'creating'} role:`, err);
      setFormError(
        err.message || translate('componentRole.saveError', 'Error: {message}').replace('{message}', `Failed to ${isEditing ? 'save' : 'create'} role.`)
      );
      toast.error(
        translate('componentRole.saveError', 'Error: {message}').replace('{message}', err.message || `Failed to ${isEditing ? 'save' : 'create'} role.`)
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell onClose={() => onClose(false)} width="28rem" labelledBy="roledialog-dialog-title">
      {/* Header */}
      <div className="flex justify-between items-center mb-4 border-b pb-3">
        <h2 id="roledialog-dialog-title" className="text-base font-semibold text-gray-900">
          {isEditing
            ? translate('componentRole.editform.title', 'Edit Application Role')
            : translate('componentRole.addform.title', 'Create New Application Role')}
        </h2>
        <button onClick={() => onClose(false)} disabled={isLoading || isFetchingData} className="btn-icon">
          <X size={24} />
        </button>
      </div>

      {/* Loading/Error State */}
      {isFetchingData && <div className="text-center p-4 text-gray-500 dark:text-gray-400">{translate('componentRole.loadingRoles', 'Loading roles...')}</div>}
      {formError && <div className="mb-4 text-red-700 bg-red-100 p-3 rounded-md border border-red-200">{formError}</div>}

      {/* Form */}
      {!isFetchingData && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="roleName" className="block text-sm font-medium text-gray-700">
              {translate('componentRole.form.roleName', 'Role Name')} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="roleName"
              value={roleName}
              onChange={e => setRoleName(e.target.value)}
              required
              className="input mt-1 w-full"
              placeholder={translate('componentRole.form.roleName.placeholder', 'e.g., TENANT_ADMIN')}
            />
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700">
              {translate('componentRole.form.description', 'Description (Optional)')}
            </label>
            <input
              type="text"
              id="description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="input mt-1 w-full"
              placeholder={translate('componentRole.form.description.placeholder', "Briefly describe the role's purpose")}
            />
          </div>
          <div>
            <label htmlFor="technical" className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" id="technical" checked={technical} onChange={e => setTechnical(e.target.checked)} className="mt-1" />
              <span>
                {translate('componentRole.form.technical', 'For a technical account only — not for people')}
                <span className="block text-xs text-gray-500">
                  {translate(
                    'componentRole.form.technical.hint',
                    'Marked roles are shown with a warning wherever roles can be assigned. ' +
                      'Use this for roles a service or API caller signs in with, such as SYSTEM.'
                  )}
                </span>
              </span>
            </label>
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
            <button type="button" onClick={() => onClose(false)} disabled={isLoading} className="btn-secondary">
              {translate('translation.cancelbutton', 'Cancel')}
            </button>
            <button type="submit" disabled={isLoading || isFetchingData} className="btn-primary min-w-[100px]">
              {isLoading ? (
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
              ) : isEditing ? (
                translate('translation.savebutton', 'Save Changes')
              ) : (
                translate('componentRole.addButton', 'Create Role')
              )}
            </button>
          </div>
        </form>
      )}
    </DialogShell>
  );
};

export default RoleDialog;
