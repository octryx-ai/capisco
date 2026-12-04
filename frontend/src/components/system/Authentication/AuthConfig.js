import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

// Import authentication components
import GeneralSettings from './GeneralSettings';
import OAuthProviders from './OAuthProviders';
// Remove LdapSettings import since it doesn't exist
import authService from '../../../services/authService';
import { Loading, PageHeader } from '../../ui';
import { CxTabs, Notice, SaveBar } from '../../ui/SettingsSection';

const AuthConfig = () => {
  // Safely destructure with default empty object to avoid errors
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { translate } = useDynamicTranslation();

  const [settings, setSettings] = useState([]);
  const [savedSettings, setSavedSettings] = useState([]);
  const [providers, setProviders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const [tabIndex, setTabIndex] = useState(0);

  // Get OAuth enabled state for passing to providers
  const isOAuthEnabled = settings.find(s => s.key === 'oauth_enabled')?.value === 'true';

  // Fetch auth settings
  const fetchAuthSettings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authService.getAuthSettings();
      setSettings(response.data);
      setSavedSettings(response.data);
    } catch (err) {
      console.error('Error fetching auth settings:', err);
      setError(translate('componentProps.authsetting.error.loading', 'Error loading the authentication settings.'));
      toast.error(translate('componentProps.authsetting.error.loading', 'Error loading the authentication settings.'));
    } finally {
      setIsLoading(false);
    }
  }, [translate]);

  // Fetch OAuth providers
  const fetchOAuthProviders = useCallback(async () => {
    try {
      const response = await authService.getAdminOAuthProviders();
      setProviders(response.data);
    } catch (err) {
      console.error('Error fetching OAuth providers:', err);
      // Don't show toast for this as it's secondary to the main settings
    }
  }, []);

  // Initial data loading
  useEffect(() => {
    // Only call setActiveMenu if it exists
    if (setActiveMenu) {
      setActiveMenu('auth-settings');
    }
    fetchAuthSettings();
    fetchOAuthProviders();
  }, [setActiveMenu, fetchAuthSettings, fetchOAuthProviders]);

  // Handle setting change
  const handleSettingChange = (key, value) => {
    // A setting the server has not stored yet (a newer switch) is added rather than dropped.
    setSettings(prev =>
      prev.some(setting => setting.key === key) ? prev.map(setting => (setting.key === key ? { ...setting, value } : setting)) : [...prev, { key, value }]
    );
  };

  // Save all settings
  const handleSaveSettings = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await authService.updateAuthSettings(settings);
      setSavedSettings(settings);
      toast.success(translate('componentProps.authsetting.saveSuccess', 'Settings saved successfully'));
    } catch (err) {
      console.error('Error saving auth settings:', err);
      // The server says why it refused (a value out of range, no other way to sign in left).
      const reason = err.response?.status === 400 ? err.response?.data?.message : null;
      const message = reason || translate('componentProps.authsetting.error.saving', 'Error saving the settings.');
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  // Handle provider changes
  const handleProviderChange = updatedProvider => {
    setProviders(prev => prev.map(p => (p.id === updatedProvider.id ? updatedProvider : p)));
  };

  const handleAddProvider = newProvider => {
    setProviders(prev => [...prev, newProvider]);
  };

  const handleDeleteProvider = providerId => {
    setProviders(prev => prev.filter(p => p.id !== providerId));
  };

  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);
  const tabs = [
    { id: 'general', label: translate('componentProps.authsetting.tab.general', 'General') },
    { id: 'oauth', label: translate('componentProps.authsetting.tab.oauth', 'OAuth Configuration'), count: providers.length || undefined }
  ];
  const activeTab = tabIndex === 1 ? 'oauth' : 'general';

  return (
    <div className="cx-form-page">
      <PageHeader
        title={translate('componentProps.authsetting.title', 'Authentication Settings')}
        description={translate(
          'authenticationSettings.description',
          'How people sign in: local accounts and single sign-on, session and lockout limits, token validity and the OAuth providers.'
        )}
      />

      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}

      {isLoading ? (
        <Loading label={translate('componentProps.authsetting.loadingSettings', 'Loading settings...')} />
      ) : (
        <>
          <CxTabs
            idBase="auth-settings"
            label={translate('componentProps.authsetting.title', 'Authentication Settings')}
            tabs={tabs}
            active={activeTab}
            onChange={id => setTabIndex(id === 'oauth' ? 1 : 0)}
          />
          <div id="auth-settings-panel" role="tabpanel" aria-labelledby={`auth-settings-tab-${activeTab}`}>
            {activeTab === 'general' ? (
              <>
                <GeneralSettings settings={settings} onSettingChange={handleSettingChange} />
                <div style={{ marginTop: '12px' }}>
                  <SaveBar
                    sticky
                    dirty={dirty}
                    saving={isSaving}
                    onSave={handleSaveSettings}
                    onDiscard={() => setSettings(savedSettings)}
                    saveLabel={
                      isSaving
                        ? translate('componentProps.authsetting.saving', 'Saving...')
                        : translate('componentProps.authsetting.saveChanges', 'Save Changes')
                    }
                    discardLabel={translate('adminSettings.discard', 'Discard')}
                    dirtyLabel={translate('adminSettings.unsaved', 'Unsaved changes')}
                    cleanLabel={translate('adminSettings.allSaved', 'All changes saved')}
                  />
                </div>
              </>
            ) : (
              <OAuthProviders
                providers={providers}
                onProviderChange={handleProviderChange}
                onAddProvider={handleAddProvider}
                onDeleteProvider={handleDeleteProvider}
                isOAuthEnabled={isOAuthEnabled}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AuthConfig;
