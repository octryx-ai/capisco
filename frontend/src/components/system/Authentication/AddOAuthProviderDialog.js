import React, { useState } from 'react';
import { showToast } from '../../../appbuilder/utils/toast';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const AddOAuthProviderDialog = ({ isOpen, onClose, onAddProvider, providerTypes, loading }) => {
  const { translate } = useDynamicTranslation();
  const initialProviderState = {
    name: '',
    type: providerTypes[0]?.value || 'CUSTOM', // Default to first type or CUSTOM
    clientId: '',
    clientSecret: '',
    authorizationUri: '',
    tokenUri: '',
    userInfoUri: '',
    jwkSetUri: '',
    issuerUri: '',
    redirectUri: '',
    enabled: true, // Default to enabled
    scopes: ['openid', 'email', 'profile'],
    usernameClaim: '',
    allowedEmailDomains: []
  };
  const [newProvider, setNewProvider] = useState(initialProviderState);

  const handleInputChange = e => {
    const { name, value } = e.target;
    setNewProvider({ ...newProvider, [name]: value });
  };

  const handleTypeChange = e => {
    const type = e.target.value;
    // Reset fields that might not apply to the new type or have standard values
    setNewProvider({
      ...initialProviderState, // Start fresh but keep name
      name: newProvider.name,
      type: type
    });
  };

  const handleSubmit = e => {
    e.preventDefault();
    if (!newProvider.name || !newProvider.type) {
      // No alert(): it is suppressed in embedded views.
      showToast(translate('componentProps.authsetting.addOAuthProvider.validation.emptyFields', 'Name and type are required.'), 'warning');
      return;
    }
    onAddProvider(newProvider);
    // Optionally reset form after successful add, handled by parent closing dialog
  };

  return (
    <CxDialog
      open={isOpen}
      onClose={onClose}
      size="md"
      titleId="add-oauth-title"
      title={translate('componentProps.authsetting.addOAuthProvider.title', 'Add New OAuth Provider')}
      closeLabel={translate('close', 'Close')}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={loading} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="submit" disabled={loading} className="cx-btn cx-btn--primary">
            {loading
              ? translate('componentProps.authsetting.addOAuthProvider.adding', 'Adding...')
              : translate('componentProps.authsetting.addOAuthProvider.addButton', 'Add Provider')}
          </button>
        </>
      }
    >
      <CxDialogSection title={translate('oauthProviderEditor.provider', 'Provider')}>
        <CxFieldGrid>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.name', 'Name')} htmlFor="name" required>
            <input type="text" id="name" name="name" value={newProvider.name} onChange={handleInputChange} required className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.type', 'Type')} htmlFor="type" required>
            <select id="type" name="type" value={newProvider.type} onChange={handleTypeChange} required className="cx-dlg-input">
              {providerTypes.map(type => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>

      <CxDialogSection title={translate('oauthProviderEditor.credentials', 'Credentials')}>
        <CxFieldGrid>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.clientId', 'Client ID')} htmlFor="clientId">
            <input
              type="text"
              id="clientId"
              name="clientId"
              value={newProvider.clientId}
              onChange={handleInputChange}
              className="cx-dlg-input"
              autoComplete="off"
            />
          </CxField>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.clientSecret', 'Client Secret')} htmlFor="clientSecret">
            <input
              type="password"
              id="clientSecret"
              name="clientSecret"
              value={newProvider.clientSecret}
              onChange={handleInputChange}
              className="cx-dlg-input"
              autoComplete="new-password"
            />
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>

      <CxDialogSection title={translate('oauthProviderEditor.endpoints', 'Endpoints')}>
        <CxFieldGrid>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.authorizationUri', 'Authorization URI')} htmlFor="authorizationUri">
            <input
              type="url"
              id="authorizationUri"
              name="authorizationUri"
              value={newProvider.authorizationUri}
              onChange={handleInputChange}
              className="cx-dlg-input"
            />
          </CxField>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.tokenUri', 'Token URI')} htmlFor="tokenUri">
            <input type="url" id="tokenUri" name="tokenUri" value={newProvider.tokenUri} onChange={handleInputChange} className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.userInfoUri', 'User Info URI')} htmlFor="userInfoUri">
            <input type="url" id="userInfoUri" name="userInfoUri" value={newProvider.userInfoUri} onChange={handleInputChange} className="cx-dlg-input" />
          </CxField>
          <CxField label={translate('componentProps.authsetting.addOAuthProvider.jwkSetUri', 'JWK Set URI')} htmlFor="jwkSetUri">
            <input type="url" id="jwkSetUri" name="jwkSetUri" value={newProvider.jwkSetUri} onChange={handleInputChange} className="cx-dlg-input" />
          </CxField>
          <CxField
            span={2}
            label={translate('componentProps.authsetting.oauthProviders.issuerUri', 'Issuer')}
            htmlFor="issuerUri"
            help={translate(
              'componentProps.authsetting.oauthProviders.issuerUriHelp',
              'The "iss" value of the provider\'s ID tokens; together with the JWK Set URI it is required for sign-in.'
            )}
          >
            <input type="url" id="issuerUri" name="issuerUri" value={newProvider.issuerUri} onChange={handleInputChange} className="cx-dlg-input" />
          </CxField>
          <CxField
            span={2}
            label={translate('componentProps.authsetting.addOAuthProvider.redirectUri', 'Redirect URI')}
            htmlFor="redirectUri"
            help={translate(
              'componentProps.authsetting.addOAuthProvider.redirectUri.help',
              'Use {baseUrl} as a placeholder for the origin of your application; the sign-in returns to /login/oauth2/code/<name> (behind a base path, include it: {baseUrl}/<base>/login/oauth2/code/<name>).'
            )}
          >
            <input
              type="url"
              id="redirectUri"
              name="redirectUri"
              value={newProvider.redirectUri}
              onChange={handleInputChange}
              placeholder={translate('componentProps.authsetting.addOAuthProvider.redirectUri.placeholder', 'e.g., {baseUrl}/login/oauth2/code/my-provider')}
              className="cx-dlg-input"
            />
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>
    </CxDialog>
  );
};

export default AddOAuthProviderDialog;
