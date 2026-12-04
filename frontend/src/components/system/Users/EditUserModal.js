import React, { useState, useEffect } from 'react';
import { Users } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import UserTenantFields from './UserTenantFields';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import PickField from './PickField';

const EditUserModal = ({ show, onClose, formData, onInputChange, onSubmit, error, currentUser,
                         availableRoles = [], tenants = [], tenantsLoading = false }) => {
  // All hooks must be called at the top level, before any conditional returns
  const [roleSearchTerm, setRoleSearchTerm] = useState('');
  const [groupSearchTerm, setGroupSearchTerm] = useState('');
  const [availableGroups, setAvailableGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const { translate } = useDynamicTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const confirm = useConfirm();

  // Load available groups when modal opens
  useEffect(() => {
    if (show && currentUser) {
      loadAvailableGroups();
    }
  }, [show, currentUser]);

  const loadAvailableGroups = async () => {
    setGroupsLoading(true);
    try {
      const response = await fetch(`${getBackendUrl()}/api/groups`, {
        headers: getApiHeaders()
      });
      
      if (response.ok) {
        const groups = await response.json();
        setAvailableGroups(groups || []);
      }
    } catch (err) {
      console.error('Error loading groups:', err);
      setAvailableGroups([]);
    } finally {
      setGroupsLoading(false);
    }
  };
  
  // Early return pattern - explicitly shown as separate return statement for clarity
  if (!show || !currentUser) {
    return null;
  }
  
  // Handle adding a group to the selected groups
  const handleAddGroup = (group) => {
    // Get current groups array (or initialize empty array)
    const currentGroups = Array.isArray(formData.groups) ? formData.groups : [];
    
    // Only add if not already in the array
    if (!currentGroups.find(g => g.id === group.id)) {
      onInputChange({
        target: {
          name: 'groups',
          value: [...currentGroups, group]
        }
      });
    }
    
    // Clear search term after adding
    setGroupSearchTerm('');
  };
  
  // Handle removing a group
  const handleRemoveGroup = (groupId) => {
    const currentGroups = Array.isArray(formData.groups) ? formData.groups : [];
    onInputChange({
      target: {
        name: 'groups',
        value: currentGroups.filter(g => g.id !== groupId)
      }
    });
  };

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
  
  // Filter groups based on search term
  const filteredGroups = groupSearchTerm ? 
    availableGroups.filter(group => 
      group.name.toLowerCase().includes(groupSearchTerm.toLowerCase()) ||
      (group.description && group.description.toLowerCase().includes(groupSearchTerm.toLowerCase()))
    ) : [];

  // Filter roles based on search term
  const filteredRoles = roleSearchTerm ? 
    roleOptions.filter(role => 
      role.roleName.toLowerCase().includes(roleSearchTerm.toLowerCase()) ||
      (role.description && role.description.toLowerCase().includes(roleSearchTerm.toLowerCase()))
    ) : [];

  const selectedRoles = Array.isArray(formData.roles) ? formData.roles : [];
  const selectedGroups = Array.isArray(formData.groups) ? formData.groups : [];
  const rlsBadge = <span className="cx-badge cx-badge--warn cx-badge--sm">RLS</span>;

  const roleResults = filteredRoles
    .filter(role => !selectedRoles.includes(role.roleName))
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

  const groupResults = filteredGroups
    .filter(group => !selectedGroups.find(g => g.id === group.id))
    .map(group => ({
      key: group.id,
      name: group.name,
      badge: group.rowLevelSecurity ? rlsBadge : null,
      description: group.description,
      onPick: () => handleAddGroup(group),
    }));

  return (
    <CxDialog
      onClose={onClose}
      size="md"
      titleId="editusermodal-dialog-title"
      title={translate('componentProps.user.form.edit.title', 'Edit user')}
      subtitle={currentUser.username}
      closeLabel={translate('close', 'Close')}
      error={error}
      footer={(
        <>
          <button type="button" onClick={onClose} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="button" onClick={onSubmit} className="cx-btn cx-btn--primary">
            {translate('savebutton', 'Save')}
          </button>
        </>
      )}
    >
      <CxDialogSection title={translate('userEditor.account', 'Account')}>
        <CxFieldGrid>
          <CxField label={translate('componentProps.user.form.username', 'Username')} htmlFor="edit-username" required>
            <input type="text" name="username" id="edit-username" value={formData.username} onChange={onInputChange} required
                   className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.user.form.email', 'Email')} htmlFor="edit-email" required>
            <input type="email" name="email" id="edit-email" value={formData.email} onChange={onInputChange} required
                   className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.user.form.firstname', 'First name')} htmlFor="edit-firstName">
            <input type="text" name="firstName" id="edit-firstName" value={formData.firstName} onChange={onInputChange}
                   className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.user.form.lastname', 'Last name')} htmlFor="edit-lastName">
            <input type="text" name="lastName" id="edit-lastName" value={formData.lastName} onChange={onInputChange}
                   className="cx-dlg-input" />
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>

      <CxDialogSection title={translate('userEditor.access', 'Access')}>
        <CxField label={translate('componentProps.user.form.role', 'Roles')} htmlFor="edit-roles">
          <PickField
            id="edit-roles"
            value={roleSearchTerm}
            onChange={(e) => setRoleSearchTerm(e.target.value)}
            placeholder={translate('componentProps.user.form.search_role', 'Search role...')}
            open={!!roleSearchTerm}
            results={roleResults}
            emptyText={translate('componentProps.user.form.no_roles_found', 'No matching roles found')}
            tokens={selectedRoles.map(role => ({
              key: role, label: role, onRemove: () => handleRemoveRole(role),
            }))}
            noneText={translate('componentProps.user.form.no_roles_selected', 'No roles selected')}
            removeLabel={translate('adminDialog.remove', 'Remove')}
          />
        </CxField>

        {/* The two tenant fields - see UserTenantFields. */}
        <UserTenantFields
          idPrefix="edit"
          formData={formData}
          onInputChange={onInputChange}
          tenants={tenants}
          tenantsLoading={tenantsLoading}
        />

        <CxField
          label={<><Users size={13} aria-hidden="true" />{translate('componentProps.user.form.groups', 'Groups')}</>}
          htmlFor="edit-groups"
        >
          <PickField
            id="edit-groups"
            value={groupSearchTerm}
            onChange={(e) => setGroupSearchTerm(e.target.value)}
            placeholder={translate('componentProps.user.form.search_group', 'Search group...')}
            disabled={groupsLoading}
            open={!!groupSearchTerm}
            loading={groupsLoading}
            loadingText={translate('loading', 'Loading...')}
            results={groupResults}
            emptyText={translate('componentProps.user.form.no_groups_found', 'No matching groups found')}
            tokens={selectedGroups.map(group => ({
              key: group.id,
              label: group.name,
              icon: <Users size={12} aria-hidden="true" />,
              suffix: group.rowLevelSecurity ? rlsBadge : null,
              onRemove: () => handleRemoveGroup(group.id),
            }))}
            noneText={translate('componentProps.user.form.no_groups_selected', 'No groups selected')}
            removeLabel={translate('adminDialog.remove', 'Remove')}
          />
        </CxField>
      </CxDialogSection>
    </CxDialog>
  );
};

export default EditUserModal;
