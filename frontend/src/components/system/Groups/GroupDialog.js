import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';

const GroupDialog = ({ isOpen, onClose, groupId }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [isLoading, setIsLoading] = useState(false); // For save operation
  const [isFetchingData, setIsFetchingData] = useState(false); // For loading form data
  const [formError, setFormError] = useState(null);
  // Only a failed LOAD hides the form: saving blanks over a group whose data
  // never arrived would wipe it. A failed save keeps the form and its input.
  const [loadFailed, setLoadFailed] = useState(false);
  const [rlsValidationStatus, setRlsValidationStatus] = useState({ checked: false, isValid: false, message: '' });

  // Form state
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [tenantId, setTenantId] = useState(''); // Store as string ID, empty means no tenant
  const [roleId, setRoleId] = useState(''); // Store as string ID, empty means no role
  const [ssoRole, setSsoRole] = useState('');
  const [rowLevelSecurity, setRowLevelSecurity] = useState('');

  // Data for form rendering
  const [availableTenants, setAvailableTenants] = useState([]);
  const [availableRoles, setAvailableRoles] = useState([]);

  const isEditing = groupId !== null;
  const API_URL = getBackendUrl();

  // Fetch data needed for the form (tenants, roles, and existing group if editing)
  const fetchFormData = useCallback(async () => {
    setIsFetchingData(true);
    setFormError(null);
    setLoadFailed(false);
    try {
      const url = `${API_URL}/api/groups/form-data${isEditing ? `?groupId=${groupId}` : ''}`;
      const response = await fetch(url, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();

      setAvailableTenants(data.availableTenants || []);
      setAvailableRoles(data.availableRoles || []);

      if (isEditing && data.group) {
        const group = data.group;
        setGroupName(group.name || '');
        setDescription(group.description || '');
        // Use optional chaining and nullish coalescing for safety
        setTenantId(String(group.tenant?.id ?? ''));
        setRoleId(String(group.role?.id ?? ''));
        setSsoRole(group.ssoRole || '');
        setRowLevelSecurity(group.rowLevelSecurity || '');
      } else {
        // Reset for create form
        setGroupName('');
        setDescription('');
        setTenantId('');
        setRoleId('');
        setSsoRole('');
        setRowLevelSecurity('');
      }
      setRlsValidationStatus({ checked: false, isValid: false, message: '' }); // Reset RLS status on load/reset
    } catch (err) {
      console.error('Error fetching group form data:', err);
      setFormError(translate('error.loading.form', 'Failed to load form data.') + ' ' + err.message);
      setLoadFailed(true);
      toast.error(translate('error.loading.form', 'Failed to load form data.'));
    } finally {
      setIsFetchingData(false);
    }
  }, [API_URL, getApiHeaders, groupId, isEditing, translate]);

  useEffect(() => {
    if (isOpen) {
      fetchFormData();
    }
  }, [isOpen, fetchFormData]);

  // Reset RLS validation status when clause changes
  useEffect(() => {
    setRlsValidationStatus({ checked: false, isValid: false, message: '' });
  }, [rowLevelSecurity]);

  const handleValidateRls = async () => {
    if (!rowLevelSecurity.trim()) {
      setRlsValidationStatus({ checked: true, isValid: true, message: translate('componentProps.group.form.rls.empty', 'Clause is empty (valid).') });
      return;
    }
    setIsLoading(true); // Indicate activity
    setRlsValidationStatus({ checked: false, isValid: false, message: translate('componentProps.group.form.rls.validating', 'Validating...') });
    try {
      const response = await fetch(`${API_URL}/api/groups/validate-rls`, {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({ clause: rowLevelSecurity })
      });
      const data = await response.json();
      if (!response.ok) {
        // Try to parse error message from backend if available
        const errorText = await response.text();
        throw new Error(errorText || `HTTP error! status: ${response.status}`);
      }
      setRlsValidationStatus({
        checked: true,
        isValid: data.isValid,
        message: data.isValid
          ? translate('componentProps.group.form.rls.valid', 'Clause appears valid.')
          : translate('componentProps.group.form.rls.invalid', 'Clause validation failed (basic check).')
      });
      if (data.isValid) toast.info(translate('componentProps.group.form.rls.valid.toast', 'RLS clause validation passed (basic check).'));
      else toast.warn(translate('componentProps.group.form.rls.invalid.toast', 'RLS clause validation failed (basic check).'));
    } catch (err) {
      console.error('Error validating RLS clause:', err);
      setRlsValidationStatus({
        checked: true,
        isValid: false,
        message: `${translate('componentProps.group.form.rls.error', 'Validation error')}: ${err.message}`
      });
      toast.error(`${translate('componentProps.group.form.rls.error.toast', 'RLS validation error')}: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);

    // Construct the payload, sending null for empty optional fields
    const groupData = {
      name: groupName,
      description: description || null,
      // Send tenant/role as objects with ID, or null if not selected
      tenant: tenantId ? { id: parseInt(tenantId, 10) } : null,
      role: roleId ? { id: parseInt(roleId, 10) } : null,
      ssoRole: ssoRole || null,
      rowLevelSecurity: rowLevelSecurity || null
    };

    const url = isEditing ? `${API_URL}/api/groups/${groupId}` : `${API_URL}/api/groups`;
    const method = isEditing ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method: method,
        headers: getApiHeaders(),
        body: JSON.stringify(groupData)
      });

      if (!response.ok) {
        const errorData = await response.text(); // Get raw error text
        throw new Error(errorData || `HTTP error! status: ${response.status}`);
      }

      toast.success(
        isEditing
          ? translate('componentProps.group.update.success', 'Group updated successfully!')
          : translate('componentProps.group.create.success', 'Group created successfully!')
      );
      onClose(true); // Close dialog and indicate refresh needed
    } catch (err) {
      console.error(`Error ${isEditing ? 'saving' : 'creating'} group:`, err);
      setFormError(
        err.message ||
          translate(
            isEditing ? 'componentProps.group.update.error' : 'componentProps.group.create.error',
            isEditing ? 'Failed to save group.' : 'Failed to create group.'
          )
      );
      toast.error(
        `${translate('error', 'Error')}: ${
          err.message ||
          translate(
            isEditing ? 'componentProps.group.update.error' : 'componentProps.group.create.error',
            isEditing ? 'Failed to save group.' : 'Failed to create group.'
          )
        }`
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const close = () => onClose(false);

  return (
    <CxDialog
      onClose={close}
      closeDisabled={isLoading}
      size="md"
      titleId="groupdialog-dialog-title"
      title={isEditing ? translate('componentProps.group.edit.title', 'Edit Group') : translate('componentProps.group.addform.title', 'Create New Group')}
      closeLabel={translate('close', 'Close')}
      onSubmit={handleSubmit}
      error={formError}
      footer={
        <>
          <button type="button" onClick={close} disabled={isLoading} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="submit" disabled={isLoading || isFetchingData || loadFailed} className="cx-btn cx-btn--primary" style={{ minWidth: 96 }}>
            {isLoading && <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />}
            {isEditing ? translate('save.changes', 'Save Changes') : translate('savebutton', 'Save')}
          </button>
        </>
      }
    >
      {isFetchingData && <p className="cx-dlg-text cx-dlg-muted">{translate('loadingtext', 'Loading form data...')}</p>}

      {!isFetchingData && !loadFailed && (
        <>
          <CxDialogSection title={translate('componentProps.group.addform.basic', 'Basic Information')}>
            <CxFieldGrid>
              <CxField label={translate('componentProps.group.table.name', 'Group Name')} htmlFor="groupName" required>
                <input type="text" id="groupName" value={groupName} onChange={e => setGroupName(e.target.value)} required className="cx-dlg-input" />
              </CxField>
              <CxField label={translate('componentProps.group.addform.description', 'Description')} htmlFor="description" span={2}>
                <input type="text" id="description" value={description} onChange={e => setDescription(e.target.value)} className="cx-dlg-input" />
              </CxField>
            </CxFieldGrid>
          </CxDialogSection>

          <CxDialogSection title={translate('componentProps.group.addform.associations', 'Associations')}>
            <CxFieldGrid>
              <CxField label={translate('componentProps.group.addform.tenant', 'Tenant (Optional)')} htmlFor="tenantId">
                <select id="tenantId" value={tenantId} onChange={e => setTenantId(e.target.value)} className="cx-dlg-input">
                  <option value="">{translate('componentProps.group.addform.notenant', '-- No Tenant --')}</option>
                  {availableTenants.map(tenant => (
                    <option key={tenant.id} value={String(tenant.id)}>
                      {tenant.name}
                    </option>
                  ))}
                </select>
              </CxField>
              <CxField label={translate('componentProps.group.addform.applicationrole', 'Application Role (Optional)')} htmlFor="roleId">
                <select id="roleId" value={roleId} onChange={e => setRoleId(e.target.value)} className="cx-dlg-input">
                  <option value="">{translate('componentProps.group.addform.norole', '-- No Role --')}</option>
                  {availableRoles.map(role => (
                    <option key={role.id} value={String(role.id)}>
                      {role.roleName}
                    </option>
                  ))}
                </select>
              </CxField>
            </CxFieldGrid>
          </CxDialogSection>

          <CxDialogSection title={translate('componentProps.group.addform.advancedsetting', 'Advanced Settings')}>
            <CxField
              label={translate('componentProps.group.addform.ssorole', 'SSO Role Mapping (Optional)')}
              htmlFor="ssoRole"
              help={translate('componentProps.group.addform.textsso', 'Role name from your SSO provider for mapping.')}
            >
              <input type="text" id="ssoRole" value={ssoRole} onChange={e => setSsoRole(e.target.value)} className="cx-dlg-input" placeholder="" />
            </CxField>
            <CxField label={translate('componentProps.group.addform.rowlevel', 'Row-Level Security Clause (Optional)')} htmlFor="rowLevelSecurity">
              <textarea
                id="rowLevelSecurity"
                value={rowLevelSecurity}
                onChange={e => setRowLevelSecurity(e.target.value)}
                rows="3"
                className="cx-dlg-input cx-dlg-input--mono"
                placeholder="e.g., tenant_id = :tenantId OR user_id = :userId"
              />
              <div className="cx-dlg-field__row" style={{ justifyContent: 'space-between' }}>
                <span className="cx-dlg-field__help">
                  {translate('componentProps.group.addform.textrowlevel', 'SQL WHERE clause for data filtering (use with caution).')}
                </span>
                <button type="button" onClick={handleValidateRls} disabled={isLoading || !rowLevelSecurity.trim()} className="cx-btn">
                  {translate('componentProps.group.addform.buttonValidate', 'Validate Clause')}
                </button>
              </div>
              {rlsValidationStatus.checked && (
                <span
                  className={rlsValidationStatus.isValid ? 'cx-dlg-field__ok' : 'cx-dlg-field__error'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  role="status"
                >
                  {rlsValidationStatus.isValid ? <CheckCircle size={13} aria-hidden="true" /> : <AlertCircle size={13} aria-hidden="true" />}
                  {rlsValidationStatus.message}
                </span>
              )}
            </CxField>
          </CxDialogSection>
        </>
      )}
    </CxDialog>
  );
};

export default GroupDialog;
