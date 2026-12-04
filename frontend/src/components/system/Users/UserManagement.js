import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Check, X } from 'lucide-react'; // Keep icons for messages
import '../../ui/capisco-tables.css';
import axios from 'axios'; // Add axios import

// Import sub-components
import UserToolbar from './UserToolbar';
import UserTable from './UserTable';
import AddUserModal from './AddUserModal'; 
// Import other modals similarly (EditUserModal, DeleteUserModal, ResetPasswordModal)
// For brevity, assuming they exist and follow the AddUserModal pattern
import EditUserModal from './EditUserModal'; // Assuming this exists
import DeleteUserModal from './DeleteUserModal'; // Assuming this exists
import ResetPasswordModal from './ResetPasswordModal'; // Assuming this exists


const UserManagement = () => {
  const { t } = useTranslation();
  // Safely destructure with default empty object to avoid errors
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getApiHeaders, getBackendUrl, user: currentUserFromAuth } = useAuth();
  const { translate, i18n } = useDynamicTranslation();
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);
  const [currentUser, setCurrentUser] = useState(null); // User being edited/deleted
  const [formData, setFormData] = useState({
    username: '', email: '', password: '', firstName: '', lastName: '', roles: [], groups: [],
    isActive: true, assignedTenantId: '', tenantMarker: ''
  });
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [modalError, setModalError] = useState(null); // Specific error for modals
  // Add state for available roles
  const [availableRoles, setAvailableRoles] = useState([]);
  // The tenants an assignment can point at.
  const [tenants, setTenants] = useState([]);
  const [tenantsLoading, setTenantsLoading] = useState(false);

  const API_URL = `${getBackendUrl()}/api/users`;

  // --- API Call Helper ---
  const makeApiCall = useCallback(async (url, method, body = null) => {
    // Clear errors before new call
    setError(null); 
    setModalError(null);
    setSuccess(null);
    try {
      const headers = { ...getApiHeaders(), 'Content-Type': 'application/json' };
      const options = { method, headers, body: body ? JSON.stringify(body) : null };
      const response = await fetch(url, options);
      
      // Try parsing JSON even for errors, backend might send structured error
      const responseData = await response.json().catch(() => null); 

      if (!response.ok) {
        // Use message from responseData if available, otherwise construct generic error
        const errorMessage = responseData?.message || responseData?.error || `API Error: ${response.status}`;
        console.error("API Error Data:", responseData); // Log detailed error
        throw new Error(errorMessage);
      }
      return responseData;
    } catch (err) {
      console.error(`API call failed: ${method} ${url}`, err);
      // Set general error for display outside modals
      setError(err.message || t('componentProps.user.unknownError', { defaultValue: 'An unknown error occurred.' }));
      // Set modal error specifically for display inside modals
      setModalError(err.message || t('componentProps.user.unknownError', { defaultValue: 'An unknown error occurred.' }));
      throw err; // Re-throw to stop further processing in handlers
    }
  }, [getApiHeaders, getBackendUrl]); // Added getBackendUrl dependency


  // --- Fetch Users ---
  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(API_URL, { headers: getApiHeaders() });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `HTTP error! status: ${response.status}` }));
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      const mappedUsers = data.map(u => ({
        ...u,
        isActive: u.active !== undefined ? u.active : (typeof u.isActive === 'boolean' ? u.isActive : false),
        roles: u.roles || [],
        groups: u.groups || []
      }));
      setUsers(mappedUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
      setError(t('componentProps.user.loadFailed', { defaultValue: 'The user data could not be loaded: {{detail}}', detail: error.message }));
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getApiHeaders, makeApiCall]); // makeApiCall depends on getApiHeaders

  // --- Fetch Available Roles ---
  const fetchRoles = useCallback(async () => {
    try {
      const backendUrl = getBackendUrl();
      const response = await axios.get(
        `${backendUrl}/api/menu/available-roles`, 
        { headers: getApiHeaders() }
      );
      setAvailableRoles(response.data);
    } catch (error) {
      console.warn('Using mock roles because API is not available:', error);
      // Without the API only the two built-in roles are known.
      setAvailableRoles([
        { id: 1, roleName: 'USER', description: 'Standard user' },
        { id: 2, roleName: 'ADMIN', description: 'Administrator' }
      ]);
    }
  }, [getBackendUrl, getApiHeaders]);

  // --- Fetch Tenants ---
  // The list behind the tenant assignment. An empty list is not fatal: the
  // field then offers "no tenant" only, and the rest of the screen works.
  const fetchTenants = useCallback(async () => {
    setTenantsLoading(true);
    try {
      const response = await fetch(`${getBackendUrl()}/api/tenants`, { headers: getApiHeaders() });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setTenants(Array.isArray(data)
        ? [...data].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
        : []);
    } catch (err) {
      console.warn('Tenants could not be loaded:', err);
      setTenants([]);
    } finally {
      setTenantsLoading(false);
    }
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    fetchUsers();
    fetchRoles(); // Add role fetching
    fetchTenants();
  }, [fetchUsers, fetchRoles, fetchTenants]);

  // --- Filter Logic ---
  const filteredUsers = users.filter(user => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch =
      (user.username && user.username.toLowerCase().includes(searchLower)) ||
      (user.email && user.email.toLowerCase().includes(searchLower)) ||
      (user.firstName && user.lastName && `${user.firstName} ${user.lastName}`.toLowerCase().includes(searchLower));
    if (filter === 'all') return matchesSearch;
    if (filter === 'active') return matchesSearch && !!user.isActive;
    if (filter === 'inactive') return matchesSearch && !user.isActive;
    return matchesSearch;
  });

  /**
   * The tenant assignment as the API wants it: a number, or null for "none".
   *
   * <p>An empty selection must reach the server as null and not as "" - the
   * empty string would be a value, and a value has to point at a tenant.
   */
  const tenantIdForRequest = (value) =>
    value === '' || value === null || value === undefined ? null : Number(value);

  // --- Form Input Handler ---
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // --- CRUD Handlers ---
  const handleAddUser = async () => {
    setModalError(null); // Clear modal error on new attempt
    if (!formData.username || !formData.email || !formData.password) {
      setModalError(t('componentProps.user.fillRequired', { defaultValue: 'Please fill in all required fields (*).' }));
      return;
    }
    if (formData.password.length < 6 || formData.password.length > 40) {
       setModalError(t('componentProps.user.passwordLength', { defaultValue: 'The password has to be between 6 and 40 characters long.' }));
       return;
    }
    try {
      const payload = { 
        ...formData, 
        roles: Array.isArray(formData.roles) ? formData.roles : 
          formData.role ? [formData.role.toUpperCase()] : ['USER'],
        groups: Array.isArray(formData.groups) ? formData.groups.map(g => ({ id: g.id })) : [],
        // The two tenant fields, each under its own name. The select carries
        // the id as text; the assignment is a relation and travels as a number.
        assignedTenantId: tenantIdForRequest(formData.assignedTenantId),
        tenantMarker: formData.tenantMarker ? String(formData.tenantMarker).trim() : null
      };
      await makeApiCall(API_URL, 'POST', payload);
      setSuccess(t('componentProps.user.created', { defaultValue: 'User created.' }));
      setShowAddModal(false);
      fetchUsers();
      setFormData({ username: '', email: '', password: '', firstName: '', lastName: '', roles: [], groups: [],
        isActive: true, assignedTenantId: '', tenantMarker: '' });
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      // Error is set in makeApiCall and modalError state
    }
  };

  const handleEditUser = async () => {
    setModalError(null);
    if (!formData.username || !formData.email) {
      setModalError(t('componentProps.user.nameEmailRequired', { defaultValue: 'User name and e-mail are required fields.' }));
      return;
    }
    try {
      // Exclude password AND isActive from the payload
      const { password, isActive, ...payload } = formData; 
      
      payload.roles = Array.isArray(payload.roles) ? payload.roles : 
        payload.role ? [payload.role.toUpperCase()] : ['USER'];
      payload.groups = Array.isArray(payload.groups) ? payload.groups.map(g => ({ id: g.id })) : [];
      // Both tenant fields are sent explicitly, each under its own name. The
      // form has them, so it owns them: the server keeps a field it is not
      // sent, which is what protects a user's assignment from a screen that
      // does not show it.
      payload.assignedTenantId = tenantIdForRequest(payload.assignedTenantId);
      payload.tenantMarker = payload.tenantMarker ? String(payload.tenantMarker).trim() : null;
      // The old, ambiguous name - it wrote the marker while its caller meant
      // the assignment, and the server refuses it now.
      delete payload.tenantId;
      delete payload.assignedTenantName;

      delete payload.role;

      await makeApiCall(`${API_URL}/${currentUser.id}`, 'PUT', payload);
      setSuccess(t('componentProps.user.updated', { defaultValue: 'User updated.' }));
      setShowEditModal(false);
      fetchUsers();
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
       // Error is set in makeApiCall and modalError state
    }
  };

  const handleDeleteUser = async () => {
    setModalError(null);
    try {
      await makeApiCall(`${API_URL}/${currentUser.id}`, 'DELETE');
      setSuccess(t('componentProps.user.deleted', { defaultValue: 'User deleted.' }));
      setShowDeleteModal(false);
      fetchUsers();
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      setShowDeleteModal(false); // Close modal even on error
       // Error is set in makeApiCall and modalError state
    }
  };

  const handleToggleStatus = async (userId, currentStatus) => {
    // No modal involved, use general error state
    setError(null); 
    try {
      const newStatus = !currentStatus;
      await makeApiCall(`${API_URL}/${userId}/status`, 'PATCH', { isActive: newStatus });
      setSuccess(newStatus
        ? t('componentProps.user.activated', { defaultValue: 'User activated.' })
        : t('componentProps.user.deactivated', { defaultValue: 'User deactivated.' }));
      fetchUsers();
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      // Error is set in makeApiCall and general error state
    }
  };

  const handleResetPassword = async () => {
    setModalError(null);
    if (!formData.password) {
      setModalError(t('componentProps.user.passwordRequired', { defaultValue: 'Please enter a new password.' }));
      return;
    }
    if (formData.password.length < 6 || formData.password.length > 40) {
      setModalError(t('componentProps.user.passwordLength', { defaultValue: 'The password has to be between 6 and 40 characters long.' }));
      return;
    }
    try {
      await makeApiCall(`${API_URL}/${currentUser.id}/reset-password`, 'POST', { password: formData.password });
      setSuccess(t('componentProps.user.passwordReset', { defaultValue: 'Password reset.' }));
      setShowResetPasswordModal(false);
      setFormData(prev => ({ ...prev, password: '' }));
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
       // Error is set in makeApiCall and modalError state
    }
  };

  // --- Modal Openers ---
  const openAddModal = () => {
    setModalError(null); // Clear modal error when opening
    setFormData({ username: '', email: '', password: '', firstName: '', lastName: '', roles: [], groups: [],
      isActive: true, assignedTenantId: '', tenantMarker: '' });
    setShowAddModal(true);
  };

  const openEditModal = (user) => {
    setModalError(null);
    setCurrentUser(user);
    // The loaded user is the truth: everything the form does not edit travels
    // along unchanged.
    setFormData({
      ...user,
      username: user.username || '',
      email: user.email || '',
      password: '',
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      roles: user.roles || [],
      groups: user.groups || [],
      // The select works on text, the API on a number - and "no assignment"
      // has to stay distinguishable from "tenant 0".
      assignedTenantId: user.assignedTenantId != null ? String(user.assignedTenantId) : '',
      tenantMarker: user.tenantMarker || '',
    });
    setShowEditModal(true);
  };

  const openDeleteModal = (user) => {
    setModalError(null);
    setCurrentUser(user);
    setShowDeleteModal(true);
  };

  const openResetPasswordModal = (user) => {
    setModalError(null);
    setCurrentUser(user);
    setFormData(prev => ({ ...prev, password: '' })); // Only reset password field
    setShowResetPasswordModal(true);
  };

  // --- Helper Functions ---
  /** Format last-login timestamps using the current UI language. */
  const formatDate = (dateString) => {
    if (!dateString) return translate('users.neverLoggedIn', 'Never');
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return translate('users.invalidDate', 'Invalid date');
      }
      return new Intl.DateTimeFormat(i18n.language || undefined, {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(date);
    } catch (error) {
      console.warn('Error formatting date:', dateString, error);
      return translate('users.invalidDate', 'Invalid date');
    }
  };

  return (
    <div>
      <UserToolbar
        searchTerm={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        filter={filter}
        onFilterChange={(e) => setFilter(e.target.value)}
        onRefresh={fetchUsers}
        onAddUser={openAddModal}
        count={isLoading ? undefined : filteredUsers.length}
        isLoading={isLoading}
      />

      {/* General Success/Error Messages */}
      {success && (
        <div className="admin-directory-notice admin-directory-notice--ok" role="status">
          <Check size={14} aria-hidden="true" /><span>{success}</span>
        </div>
      )}
      {error && ( // Display general errors here
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <X size={14} aria-hidden="true" /><span>{error}</span>
        </div>
      )}

      <UserTable
        users={filteredUsers}
        isLoading={isLoading}
        currentUserFromAuth={currentUserFromAuth}
        onEdit={openEditModal}
        onDelete={openDeleteModal}
        onResetPassword={openResetPasswordModal}
        onToggleStatus={handleToggleStatus}
        formatDate={formatDate}
      />

      {/* Modals */}
      <AddUserModal
        show={showAddModal}
        onClose={() => setShowAddModal(false)}
        formData={formData}
        onInputChange={handleInputChange}
        onSubmit={handleAddUser}
        error={modalError} // Pass modal-specific error
        availableRoles={availableRoles} // Pass dynamic roles
        tenants={tenants}
        tenantsLoading={tenantsLoading}
      />
      <EditUserModal // Assuming EditUserModal exists and accepts similar props
         show={showEditModal}
         onClose={() => setShowEditModal(false)}
         formData={formData}
         onInputChange={handleInputChange}
         onSubmit={handleEditUser}
         error={modalError}
         currentUser={currentUser}
         availableRoles={availableRoles} // Pass dynamic roles
         tenants={tenants}
         tenantsLoading={tenantsLoading}
      />
       <DeleteUserModal // Assuming DeleteUserModal exists
         show={showDeleteModal}
         onClose={() => setShowDeleteModal(false)}
         onSubmit={handleDeleteUser}
         currentUser={currentUser}
         error={modalError} // Pass error if needed for display
       />
       <ResetPasswordModal // Assuming ResetPasswordModal exists
         show={showResetPasswordModal}
         onClose={() => setShowResetPasswordModal(false)}
         formData={formData}
         onInputChange={handleInputChange}
         onSubmit={handleResetPassword}
         currentUser={currentUser}
         error={modalError}
       />
    </div>
  );
};

export default UserManagement;
