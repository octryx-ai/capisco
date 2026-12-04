import React, { useState, useCallback } from 'react';
import { PlusCircle, Trash2, Edit, ChevronDown, ChevronUp, ExternalLink, X } from 'lucide-react';
import { CxEmpty, Notice, SettingsSection, Switch as SwitchToggle } from '../../ui/SettingsSection';
import authService from '../../../services/authService';
import { toast } from 'react-toastify';
import AddOAuthProviderDialog from './AddOAuthProviderDialog';
import ProviderEditForm from './ProviderEditForm';
import { devLog } from '../../../utils/logger';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { useConfirm } from '../../../context/ConfirmContext';

import { OAuthProviderDetails } from './OAuthProviderDetails';
const OAuthProviders = ({
  providers = [], // Default to empty array
  onProviderChange,
  onAddProvider,
  onDeleteProvider,
  isOAuthEnabled
}) => {
  const confirm = useConfirm();
  const [expandedProviderId, setExpandedProviderId] = useState(null);
  const [editingProviderId, setEditingProviderId] = useState(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [loading, setLoading] = useState(false); // General loading state for actions
  const [testLoading, setTestLoading] = useState({}); // Loading state per provider test
  const { translate } = useDynamicTranslation();

  // Define provider types available for selection
  const providerTypes = [
    { value: 'GOOGLE', label: 'Google' },
    { value: 'MICROSOFT', label: 'Microsoft' },
    { value: 'KEYCLOAK', label: 'Keycloak' },
    { value: 'AZURE_AD', label: 'Azure AD' },
    { value: 'OKTA', label: 'Okta' },
    { value: 'JWT', label: 'JWT' },
    { value: 'CUSTOM', label: translate('componentProps.authsetting.oauthProviders.type.custom', 'Custom') }
  ];

  const toggleExpand = id => {
    setExpandedProviderId(currentId => (currentId === id ? null : id));
    setEditingProviderId(null); // Close editing when expanding/collapsing
  };

  const toggleEdit = id => {
    setEditingProviderId(currentId => (currentId === id ? null : id));
  };

  const handleProviderToggle = async provider => {
    if (!isOAuthEnabled) {
      toast.warn(translate('componentProps.authsetting.oauthProviders.oauthDisabledWarning', 'OAuth must first be activated in the general settings.'));
      return;
    }
    setLoading(true);
    try {
      const updatedProvider = { ...provider, enabled: !provider.enabled };
      const result = await authService.updateOAuthProvider(updatedProvider.id, updatedProvider);
      onProviderChange(result.data); // Update parent state with the response data
      toast.success(
        translate('componentProps.authsetting.oauthProviders.toggleEnable', 'Provider {status}', {
          status: result.data.enabled
            ? translate('componentProps.authsetting.oauthProviders.enabled', 'activated')
            : translate('componentProps.authsetting.oauthProviders.disabled', 'deactivated')
        })
      );
    } catch (error) {
      console.error('Error toggling provider:', error);
      toast.error(
        translate('componentProps.authsetting.oauthProviders.updateError', 'Error changing provider status: {message}', {
          message: error.response?.data?.message || error.message
        })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleProviderSave = async provider => {
    setLoading(true);
    try {
      // An empty secret keeps the stored one; the server never sends a stored secret back.
      const { clientSecret, ...rest } = provider;
      const payload = clientSecret ? { ...rest, clientSecret } : rest;
      const result = await authService.updateOAuthProvider(provider.id, payload);
      onProviderChange(result.data); // Update parent state with the response data
      setEditingProviderId(null); // Exit edit mode
      toast.success(translate('componentProps.authsetting.oauthProviders.updateSuccess', 'Provider successfully updated'));
    } catch (error) {
      console.error('Error updating provider:', error);
      toast.error(
        translate('componentProps.authsetting.oauthProviders.updateError', 'Error updating provider: {message}', {
          message: error.response?.data?.message || error.message
        })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAddProvider = async providerToAdd => {
    setLoading(true);
    try {
      const result = await authService.createOAuthProvider(providerToAdd);
      onAddProvider(result.data); // Update parent state with the new provider data
      setShowAddDialog(false); // Close dialog
      toast.success(translate('componentProps.authsetting.oauthProviders.addSuccess', 'Provider successfully added'));
    } catch (error) {
      console.error('Error adding provider:', error);
      toast.error(
        translate('componentProps.authsetting.oauthProviders.addError', 'Error adding provider: {message}', {
          message: error.response?.data?.message || error.message
        })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProviderClick = async id => {
    if (
      !(await confirm({
        message: translate(
          'componentProps.authsetting.oauthProviders.deleteConfirmation',
          'Are you sure you want to delete this provider? This action cannot be undone.'
        )
      }))
    ) {
      return;
    }
    setLoading(true);
    try {
      await authService.deleteOAuthProvider(id);
      onDeleteProvider(id); // Update parent state
      toast.success(translate('componentProps.authsetting.oauthProviders.deleteSuccess', 'Provider successfully deleted'));
      if (expandedProviderId === id) setExpandedProviderId(null); // Collapse if deleted
      if (editingProviderId === id) setEditingProviderId(null); // Close edit mode if deleted
    } catch (error) {
      console.error('Error deleting provider:', error);
      toast.error(
        translate('componentProps.authsetting.oauthProviders.deleteError', 'Error deleting provider: {message}', {
          message: error.response?.data?.message || error.message
        })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTestProvider = async providerId => {
    setTestLoading(prev => ({ ...prev, [providerId]: true }));
    try {
      const response = await authService.testOAuthProvider(providerId);
      if (response.data.success) {
        toast.success(
          translate('componentProps.authsetting.oauthProviders.testSuccess', 'Provider test successful: {message}', {
            message: response.data.message || 'Configuration valid'
          })
        );
      } else {
        toast.error(
          translate('componentProps.authsetting.oauthProviders.testFailed', 'Provider test failed: {message}', {
            message: response.data.message || 'Configuration invalid'
          })
        );
      }
      // Replace any console.logs with safer version
      devLog('Provider test result', { providerId, success: response.data.success });
    } catch (error) {
      console.error('Error testing provider:', error);
      toast.error(
        translate('componentProps.authsetting.oauthProviders.testConnectionError', 'Connection error while testing: {message}', {
          message: error.response?.data?.message || error.message
        })
      );
    } finally {
      setTestLoading(prev => ({ ...prev, [providerId]: false }));
    }
  };

  // Use useCallback to prevent unnecessary re-renders of child components
  const handleInputChange = useCallback(
    (provider, field, value) => {
      // Replace any console.logs with safer version
      devLog(`Updating provider field: ${field}`, { providerId: provider.id, field });

      // Directly update the provider object passed to the parent
      onProviderChange({ ...provider, [field]: value });
    },
    [onProviderChange]
  );

  // --- Provider Card Component ---
  const ProviderCard = ({ provider }) => {
    const isEditing = editingProviderId === provider.id;
    const isExpanded = expandedProviderId === provider.id;
    const isTesting = testLoading[provider.id];

    // Ensure nested properties and arrays exist for editing/display
    const currentProvider = {
      ...provider,
      name: provider.name || '',
      clientId: provider.clientId || '',
      clientSecret: provider.clientSecret || '',
      issuerUri: provider.issuerUri || '',
      authorizationUri: provider.authorizationUri || '',
      tokenUri: provider.tokenUri || '',
      userInfoUri: provider.userInfoUri || '',
      jwkSetUri: provider.jwkSetUri || '',
      redirectUri: provider.redirectUri || '',
      scopes: provider.scopes || [],
      allowedEmailDomains: provider.allowedEmailDomains || [],
      usernameClaim: provider.usernameClaim || ''
    };

    const typeLabel = providerTypes.find(pt => pt.value === provider.type)?.label || provider.type;
    const active = provider.enabled && isOAuthEnabled;
    return (
      <div className="cx-oauth-provider" style={{ borderBottom: '1px solid var(--apb-border)' }}>
        {/* Provider header */}
        <div className="flex items-center justify-between" style={{ gap: '12px', padding: '10px 16px', minHeight: '48px' }}>
          <div className="flex items-center flex-grow min-w-0" style={{ gap: '8px' }}>
            <button
              type="button"
              onClick={() => toggleExpand(provider.id)}
              className="cx-btn cx-btn--icon"
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? translate('componentProps.authsetting.oauthProviders.action.collapse', 'Collapse')
                  : translate('componentProps.authsetting.oauthProviders.action.expand', 'Expand')
              }
            >
              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <div className="min-w-0">
              <div className="cx-table__name" style={{ fontSize: '14px' }}>
                {currentProvider.name}
              </div>
              <div className="cx-table__desc">{typeLabel}</div>
            </div>
            <span className={active ? 'cx-badge cx-badge--ok' : 'cx-badge'}>
              {active ? translate('adminSettings.state.active', 'Active') : translate('adminSettings.state.inactive', 'Inactive')}
            </span>
          </div>

          <div className="flex items-center flex-shrink-0" style={{ gap: '6px' }}>
            <SwitchToggle
              checked={!!provider.enabled}
              onChange={() => handleProviderToggle(provider)}
              disabled={!isOAuthEnabled || loading}
              title={
                isOAuthEnabled
                  ? provider.enabled
                    ? translate('componentProps.authsetting.oauthProviders.action.deactivate', 'Deactivate')
                    : translate('componentProps.authsetting.oauthProviders.action.activate', 'Activate')
                  : translate('componentProps.authsetting.oauthProviders.oauthDisabledWarning.short', 'OAuth is globally disabled')
              }
              label={translate('componentProps.authsetting.oauthProviders.action.toggle', 'Toggle provider activation')}
            />
            {isExpanded && (
              <>
                <button
                  type="button"
                  onClick={() => toggleEdit(provider.id)}
                  className="cx-btn cx-btn--icon"
                  aria-pressed={isEditing}
                  title={
                    isEditing
                      ? translate('componentProps.authsetting.oauthProviders.editMode.cancel', 'Cancel editing')
                      : translate('componentProps.authsetting.oauthProviders.action.edit', 'Edit')
                  }
                  aria-label={
                    isEditing
                      ? translate('componentProps.authsetting.oauthProviders.editMode.cancel', 'Cancel editing')
                      : translate('componentProps.authsetting.oauthProviders.action.edit', 'Edit')
                  }
                  disabled={loading}
                >
                  {isEditing ? <X size={13} /> : <Edit size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteProviderClick(provider.id)}
                  className="cx-btn cx-btn--icon cx-btn--danger"
                  title={translate('componentProps.authsetting.oauthProviders.action.delete', 'Delete')}
                  aria-label={translate('componentProps.authsetting.oauthProviders.action.delete', 'Delete')}
                  disabled={loading}
                >
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Provider details - Collapsible Content */}
        {isExpanded && (
          <OAuthProviderDetails
            provider={provider}
            currentProvider={currentProvider}
            isEditing={isEditing}
            isTesting={isTesting}
            loading={loading}
            providerTypes={providerTypes}
            toggleEdit={toggleEdit}
            handleInputChange={handleInputChange}
            handleProviderSave={handleProviderSave}
            handleTestProvider={handleTestProvider}
            translate={translate}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {!isOAuthEnabled && (
        <Notice tone="warn">
          {translate(
            'componentProps.authsetting.oauthProviders.oauthDisabledWarning',
            'OAuth is currently globally disabled. Enable it in the "General Settings" to configure and use providers.'
          )}
        </Notice>
      )}

      <SettingsSection
        title={translate('componentProps.authsetting.oauthProviders.title', 'Configured Providers')}
        help={translate('authenticationSettings.providersHelp', 'Identity providers people can sign in with. Secrets are stored and never shown again.')}
        body="flush"
        actions={
          <button
            type="button"
            onClick={() => setShowAddDialog(true)}
            disabled={!isOAuthEnabled || loading}
            className="cx-btn cx-btn--primary"
            title={
              !isOAuthEnabled
                ? translate('componentProps.authsetting.oauthProviders.oauthDisabledTooltip', 'OAuth must be globally activated')
                : translate('componentProps.authsetting.oauthProviders.addProviderTooltip', 'Add new provider')
            }
          >
            <PlusCircle size={13} />
            {translate('componentProps.authsetting.oauthProviders.addButton', 'Add Provider')}
          </button>
        }
      >
        {providers.length === 0 ? (
          <CxEmpty title={translate('componentProps.authsetting.oauthProviders.emptyState', 'No OAuth providers configured.')}>
            {translate('authenticationSettings.providersEmpty', 'Add a provider to offer single sign-on next to the local login.')}
          </CxEmpty>
        ) : (
          <div style={{ marginBottom: '-1px' }}>
            {providers.map(provider => (
              <ProviderCard key={provider.id} provider={provider} />
            ))}
          </div>
        )}
      </SettingsSection>

      {/* Add Provider Dialog */}
      <AddOAuthProviderDialog
        isOpen={showAddDialog}
        onClose={() => setShowAddDialog(false)}
        onAddProvider={handleConfirmAddProvider}
        providerTypes={providerTypes}
        loading={loading}
      />
    </div>
  );
};

export default OAuthProviders;
