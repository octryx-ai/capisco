import React from 'react';
import { ExternalLink } from 'lucide-react';
import ProviderEditForm from './ProviderEditForm';

/** The expanded part of an OAuth provider card: its settings read-only, or the edit form, plus the connection test. */
export function OAuthProviderDetails({
  provider,
  currentProvider,
  isEditing,
  isTesting,
  loading,
  providerTypes,
  toggleEdit,
  handleInputChange,
  handleProviderSave,
  handleTestProvider,
  translate
}) {
  return (
    <>
      <div style={{ padding: '4px 16px 14px 50px' }}>
        {isEditing ? (
          // --- EDITING MODE ---
          <ProviderEditForm
            currentProvider={currentProvider}
            providerTypes={providerTypes}
            onField={(field, value) => handleInputChange(currentProvider, field, value)}
            onCancel={() => toggleEdit(null)}
            onSave={() => handleProviderSave(currentProvider)}
            loading={loading}
            translate={translate}
          />
        ) : (
          // --- DISPLAY MODE ---
          <div className="space-y-3">
            {/* Display basic info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.clientId', 'Client ID')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.clientId || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.clientSecret', 'Client Secret')}
                </h4>
                <p style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {provider.clientSecretSet
                    ? translate('componentProps.authsetting.oauthProviders.secretConfigured', 'Configured (hidden)')
                    : translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.authorizationUri', 'Authorization URI')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.authorizationUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.tokenUri', 'Token URI')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.tokenUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.userInfoUri', 'User Info URI')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.userInfoUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div>
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.jwkSetUri', 'JWK Set URI')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.jwkSetUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div className="md:col-span-2">
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.oauthProviders.issuerUri', 'Issuer')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.issuerUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
              <div className="md:col-span-2">
                <h4 className="cx-subhead" style={{ marginBottom: 2 }}>
                  {translate('componentProps.authsetting.addOAuthProvider.redirectUri', 'Redirect URI')}
                </h4>
                <p className="text-sm break-words" style={{ fontSize: '12px', color: 'var(--apb-heading)' }}>
                  {currentProvider.redirectUri || translate('componentProps.authsetting.oauthProviders.notConfigured', 'Not configured')}
                </p>
              </div>
            </div>

            {/* Display Advanced Settings */}
            <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--apb-border)' }}>
              <h4 className="cx-subhead">{translate('componentProps.authsetting.oauthProviders.advancedSettings', 'Advanced settings')}</h4>

              <div className="mb-3">
                <h5 className="cx-field__label">{translate('componentProps.authsetting.oauthProviders.scopes.title', 'Scopes')}</h5>
                {currentProvider.scopes.length > 0 ? (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {currentProvider.scopes.map((scope, i) => (
                      <span key={i} className="cx-chip">
                        {scope}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {translate('componentProps.authsetting.oauthProviders.noScopesConfigured', 'No scopes configured')}
                  </p>
                )}
              </div>

              <div className="mb-3">
                <h5 className="cx-field__label">{translate('componentProps.authsetting.oauthProviders.emailDomains.title', 'Allowed e-mail domains')}</h5>
                {currentProvider.allowedEmailDomains.length > 0 ? (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {currentProvider.allowedEmailDomains.map((domain, i) => (
                      <span key={i} className="cx-chip">
                        {domain}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {translate('componentProps.authsetting.oauthProviders.emailDomains.none', 'None - no accounts are created automatically')}
                  </p>
                )}
              </div>

              {currentProvider.type === 'JWT' && (
                <div className="mb-3">
                  <h5 className="cx-field__label mb-1">{translate('componentProps.authsetting.oauthProviders.jwt.title', 'JWT Specific')}</h5>
                  <p className="text-sm text-gray-700">
                    {translate('componentProps.authsetting.oauthProviders.jwt.usernameClaim', 'Username Claim')}:
                    <span className="font-semibold text-gray-900 ml-1">
                      {currentProvider.usernameClaim || translate('componentProps.authsetting.oauthProviders.notSet', 'not set')}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {/* --- Action Buttons --- */}
            <div className="pt-3 flex justify-start mt-3" style={{ borderTop: '1px solid var(--apb-border)' }}>
              <button
                onClick={() => handleTestProvider(currentProvider.id)}
                className="cx-btn"
                disabled={loading || isTesting || !currentProvider.clientId || !currentProvider.enabled}
                title={
                  !currentProvider.enabled
                    ? translate('componentProps.authsetting.oauthProviders.testConnectionTooltip.disabled', 'Provider must be activated for testing')
                    : !currentProvider.clientId
                      ? translate('componentProps.authsetting.oauthProviders.testConnectionTooltip.noClientId', 'Client ID must be configured')
                      : translate('componentProps.authsetting.oauthProviders.testConnectionTooltip.default', 'Test connection')
                }
              >
                <ExternalLink size={13} />
                {isTesting
                  ? translate('componentProps.authsetting.oauthProviders.testing', 'Testing...')
                  : translate('componentProps.authsetting.oauthProviders.testConnection', 'Test connection')}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
