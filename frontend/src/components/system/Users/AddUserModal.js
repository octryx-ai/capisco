import React, { useState } from 'react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { useConfirm } from '../../../context/ConfirmContext';
import UserTenantFields from './UserTenantFields';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import PickField from './PickField';

const AddUserModal = ({ show, onClose, formData, onInputChange, onSubmit, error, availableRoles = [],
                        tenants = [], tenantsLoading = false }) => {
  const [roleSearchTerm, setRoleSearchTerm] = useState('');
  const { translate } = useDynamicTranslation();
  const confirm = useConfirm();

  if (!show) return null;

  // Handle adding a role to the selected roles
  const handleAddRole = async (role) => {
    // A technical role belongs to a service, not to a person - SYSTEM lifts
    // tenant separation for whoever holds it. The mis-click beside it is
    // easily made in a result list and cannot be seen afterwards.
    if (typeof role === 'object' && role?.technical
        && !(await confirm({
          // Custom title and button text: the dialog defaults to "delete" as
          // the most common case, and "Delete" on a button that ASSIGNS a role
          // reads as the opposite of what happens.
          title: translate('componentProps.user.form.technical_role_title', 'Technical role'),
          confirmText: translate('componentProps.user.form.technical_role_assign', 'Assign anyway'),
          // Technical roles differ in what they allow, so the warning shows the role's own description. It only
          // asserts what holds for every technical role.
          message: translate('componentProps.user.form.technical_role_confirm',
            'The role {role} is meant for a technical account, not for a person. '
            + 'It lifts the tenant separation for whoever holds it. Assign it to this user anyway?')
            .replace('{role}', role.roleName)
            + (role.description ? '\n\n' + role.description : '')
        }))) {
      return;
    }
    const roleName = typeof role === 'object' ? role.roleName : role;
    // Get current roles array (or initialize empty array)
    const currentRoles = Array.isArray(formData.roles) ? formData.roles : [];
    
    // Only add if not already in the array
    if (!currentRoles.includes(roleName)) {
      onInputChange({
        target: {
          name: 'roles',
          value: [...currentRoles, roleName]
        }
      });
    }
    
    // Clear search term after adding
    setRoleSearchTerm('');
  };
  
  // Handle removing a role
  const handleRemoveRole = (role) => {
    const currentRoles = Array.isArray(formData.roles) ? formData.roles : [];
    onInputChange({
      target: {
        name: 'roles',
        value: currentRoles.filter(r => r !== role)
      }
    });
  };
  
  // Roles come from the API; without it only the two built-in roles are known.
  const roleOptions = availableRoles.length > 0 ? availableRoles : [
    { roleName: 'USER', description: translate('role.user.description', 'Standard user') },
    { roleName: 'ADMIN', description: translate('role.admin.description', 'Administrator') }
  ];
  
  // Filter roles based on search term
  const filteredRoles = roleSearchTerm ? 
    roleOptions.filter(role => 
      role.roleName.toLowerCase().includes(roleSearchTerm.toLowerCase()) ||
      (role.description && role.description.toLowerCase().includes(roleSearchTerm.toLowerCase()))
    ) : [];

  const roleResults = filteredRoles
    .filter(role => !(Array.isArray(formData.roles) && formData.roles.includes(role.roleName)))
    .map(role => ({
      key: role.roleName,
      name: role.roleName,
      // Without this hint a technical role looks like a business role in the list.
      badge: role.technical
        ? <span className="cx-badge cx-badge--warn cx-badge--sm">{translate('componentProps.user.form.technical_role', 'Technical account')}</span>
        : null,
      // Not truncated: for a technical role this sentence is the only place
      // that says how far it reaches.
      description: role.description,
      onPick: () => handleAddRole(role),
    }));

  return (
    <CxDialog
      onClose={onClose}
      size="md"
      titleId="addusermodal-dialog-title"
      title={translate('componentProps.user.form.title', 'Add new user')}
      closeLabel={translate('close', 'Close')}
      error={error}
      footer={(
        <>
          <button type="button" onClick={onClose} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="button" onClick={onSubmit} className="cx-btn cx-btn--primary">
            {translate('componentProps.user.adduserbutton', 'Add User')}
          </button>
        </>
      )}
    >
      <CxDialogSection title={translate('userEditor.account', 'Account')}>
        <CxFieldGrid>
          <CxField label={translate('componentProps.user.form.username', 'Username')} htmlFor="add-username" required>
            <input type="text" name="username" id="add-username" value={formData.username} onChange={onInputChange} required
                   className="cx-dlg-input" autoComplete="off" />
          </CxField>
          <CxField label={translate('componentProps.user.form.email', 'Email')} htmlFor="add-email" required>
            <input type="email" name="email" id="add-email" value={formData.email} onChange={onInputChange} required
                   className="cx-dlg-input" autoComplete="off" />
          </CxField>
          <CxField label={translate('componentProps.user.form.firstname', 'First name')} htmlFor="add-firstName">
            <input type="text" name="firstName" id="add-firstName" value={formData.firstName} onChange={onInputChange}
                   className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.user.form.lastname', 'Last name')} htmlFor="add-lastName">
            <input type="text" name="lastName" id="add-lastName" value={formData.lastName} onChange={onInputChange}
                   className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.user.form.password', 'Password')} htmlFor="add-password" required>
            <input type="password" name="password" id="add-password" value={formData.password} onChange={onInputChange} required
                   className="cx-dlg-input" autoComplete="new-password" />
          </CxField>
          <CxField label={translate('userEditor.status', 'Status')}>
            <label htmlFor="add-isActive" className="cx-dlg-check" style={{ height: 30 }}>
              <input type="checkbox" name="isActive" id="add-isActive" checked={formData.isActive} onChange={onInputChange} />
              {translate('componentProps.user.form.activ', 'Active')}
            </label>
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>

      <CxDialogSection title={translate('userEditor.access', 'Access')}>
        <CxField label={translate('componentProps.user.form.role', 'Roles')} htmlFor="add-roles">
          <PickField
            id="add-roles"
            value={roleSearchTerm}
            onChange={(e) => setRoleSearchTerm(e.target.value)}
            placeholder={translate('componentProps.user.form.search_role', 'Search role...')}
            open={!!roleSearchTerm}
            results={roleResults}
            emptyText={translate('componentProps.user.form.no_roles_found', 'No matching roles found')}
            tokens={(Array.isArray(formData.roles) ? formData.roles : []).map(role => ({
              key: role, label: role, onRemove: () => handleRemoveRole(role),
            }))}
            noneText={translate('componentProps.user.form.no_roles_selected', 'No roles selected')}
            removeLabel={translate('adminDialog.remove', 'Remove')}
          />
        </CxField>
        {/* The two tenant fields - see UserTenantFields. */}
        <UserTenantFields
          idPrefix="add"
          formData={formData}
          onInputChange={onInputChange}
          tenants={tenants}
          tenantsLoading={tenantsLoading}
        />
      </CxDialogSection>
    </CxDialog>
  );
};

export default AddUserModal;
