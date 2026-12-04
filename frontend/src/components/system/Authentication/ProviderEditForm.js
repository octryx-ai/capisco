import React from 'react';
import { Save } from 'lucide-react';
import { Tab } from '@headlessui/react';
import TagManager from './TagManager';

/** The edit form of one OAuth provider; the secret field stays empty unless a new secret is typed. */
const ProviderEditForm = ({ currentProvider, providerTypes, onField, onCancel, onSave, loading, translate }) => (
  <div className="space-y-3">
    {/* Basic Info */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.name', 'Name')}</label>
        <input type="text" value={currentProvider.name} onChange={e => onField('name', e.target.value)} className="cx-input w-full" />
      </div>
      <div>
        <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.type', 'Type')}</label>
        <select
          value={currentProvider.type}
          className="cx-select w-full"
          disabled // Type cannot be changed after creation
        >
          {providerTypes.map(type => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>
    </div>

    {/* Credentials */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.clientId', 'Client ID')}</label>
        <input type="text" value={currentProvider.clientId} onChange={e => onField('clientId', e.target.value)} className="cx-input w-full" />
      </div>
      <div>
        <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.clientSecret', 'Client Secret')}</label>
        <input
          type="password" // Use password type
          value={currentProvider.clientSecret}
          placeholder={currentProvider.clientSecretSet ? translate('componentProps.authsetting.oauthProviders.secretStored', 'Stored - type to replace') : ''}
          autoComplete="new-password"
          onChange={e => onField('clientSecret', e.target.value)}
          className="cx-input w-full"
        />
        <p className="cx-field__help mt-1">
          {translate('componentProps.authsetting.oauthProviders.clientSecretNote', 'Leave empty to retain the existing secret.')}
        </p>
      </div>
    </div>

    {/* URIs */}
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.authorizationUri', 'Authorization URI')}</label>
      <input type="url" value={currentProvider.authorizationUri} onChange={e => onField('authorizationUri', e.target.value)} className="cx-input w-full" />
    </div>
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.tokenUri', 'Token URI')}</label>
      <input type="url" value={currentProvider.tokenUri} onChange={e => onField('tokenUri', e.target.value)} className="cx-input w-full" />
    </div>
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.userInfoUri', 'User Info URI')}</label>
      <input type="url" value={currentProvider.userInfoUri} onChange={e => onField('userInfoUri', e.target.value)} className="cx-input w-full" />
    </div>
    {/* JWK Set URI (often relevant for OIDC/JWT) */}
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.jwkSetUri', 'JWK Set URI')}</label>
      <input
        type="url"
        value={currentProvider.jwkSetUri}
        onChange={e => onField('jwkSetUri', e.target.value)}
        placeholder={translate('componentProps.authsetting.oauthProviders.jwkSetUri.placeholder', 'URI to JSON Web Key Set (optional)')}
        className="cx-input w-full"
      />
      <p className="cx-field__help mt-1">
        {translate('componentProps.authsetting.oauthProviders.jwkSetUriHelp', 'Is required for OIDC/JWT providers for signature verification.')}
      </p>
    </div>
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.oauthProviders.issuerUri', 'Issuer')}</label>
      <input type="url" value={currentProvider.issuerUri} onChange={e => onField('issuerUri', e.target.value)} className="cx-input w-full" />
      <p className="cx-field__help mt-1">
        {translate(
          'componentProps.authsetting.oauthProviders.issuerUriHelp',
          'The "iss" value of the provider\'s ID tokens; together with the JWK Set URI it is required for sign-in.'
        )}
      </p>
    </div>
    {/* Redirect URI */}
    <div>
      <label className="cx-field__label block mb-1">{translate('componentProps.authsetting.addOAuthProvider.redirectUri', 'Redirect URI')}</label>
      <input
        type="text" // Allow placeholder usage
        value={currentProvider.redirectUri}
        onChange={e => onField('redirectUri', e.target.value)}
        placeholder={translate('componentProps.authsetting.addOAuthProvider.redirectUri.placeholder', 'e.g., {baseUrl}/auth/callback/{providerId}')}
        className="cx-input w-full"
      />
      <p className="cx-field__help mt-1">
        {translate('componentProps.authsetting.oauthProviders.redirectUriHelp', 'Use {baseUrl} for the base URL and {providerId} for the provider ID.')}
      </p>
    </div>

    {/* --- Advanced Settings Tabs --- */}
    <div className="pt-3 mt-3" style={{ borderTop: '1px solid var(--apb-border)' }}>
      <h4 className="cx-subhead">{translate('componentProps.authsetting.oauthProviders.advancedSettings', 'Advanced settings')}</h4>
      <Tab.Group>
        <Tab.List className="cx-tabs" style={{ marginBottom: '10px' }}>
          <Tab className="cx-tabs__tab">{translate('componentProps.authsetting.oauthProviders.scopes.title', 'Scopes')}</Tab>
          <Tab className="cx-tabs__tab">{translate('componentProps.authsetting.oauthProviders.emailDomains.title', 'Allowed e-mail domains')}</Tab>
          {/* Show JWT tab only for JWT provider type */}
          {currentProvider.type === 'JWT' && (
            <Tab className="cx-tabs__tab">{translate('componentProps.authsetting.oauthProviders.jwt.title', 'JWT Specific')}</Tab>
          )}
        </Tab.List>
        <Tab.Panels>
          <Tab.Panel>
            <TagManager
              label={translate('componentProps.authsetting.oauthProviders.scopes.title', 'Scopes')}
              items={currentProvider.scopes}
              setItems={newScopes => onField('scopes', newScopes)}
              placeholder={translate('componentProps.authsetting.oauthProviders.scopes.add', 'Add scope (e.g. openid)')}
            />
            <p className="cx-field__help mt-1">
              {translate('componentProps.authsetting.oauthProviders.scopes.description', 'Requested authorizations from the provider.')}
            </p>
          </Tab.Panel>
          <Tab.Panel>
            <TagManager
              label={translate('componentProps.authsetting.oauthProviders.emailDomains.title', 'Allowed e-mail domains')}
              items={currentProvider.allowedEmailDomains}
              setItems={domains => onField('allowedEmailDomains', domains)}
              placeholder={translate('componentProps.authsetting.oauthProviders.emailDomains.add', 'Add domain (e.g. example.com)')}
            />
            <p className="cx-field__help mt-1">
              {translate(
                'componentProps.authsetting.oauthProviders.emailDomains.description',
                'People with a verified address in these domains get an account at their first sign-in. Empty: only accounts an administrator created or linked can sign in.'
              )}
            </p>
          </Tab.Panel>
          {currentProvider.type === 'JWT' && (
            <Tab.Panel className="space-y-3">
              <div>
                <label className="cx-field__label block mb-1">
                  {translate('componentProps.authsetting.oauthProviders.jwt.usernameClaim', 'Username Claim')}
                </label>
                <input
                  type="text"
                  value={currentProvider.usernameClaim}
                  onChange={e => onField('usernameClaim', e.target.value)}
                  placeholder={translate('componentProps.authsetting.oauthProviders.jwt.usernameClaim.placeholder', 'e.g. preferred_username, email, sub')}
                  className="cx-input w-full"
                />
                <p className="cx-field__help mt-1">
                  {translate('componentProps.authsetting.oauthProviders.jwt.usernameClaim.help', 'JWT claim, which is used as a unique user name.')}
                </p>
              </div>
            </Tab.Panel>
          )}
        </Tab.Panels>
      </Tab.Group>
    </div>

    {/* --- Save/Cancel Buttons --- */}
    <div className="pt-3 flex justify-end mt-3" style={{ gap: '8px', borderTop: '1px solid var(--apb-border)' }}>
      <button type="button" onClick={() => onCancel()} className="cx-btn" disabled={loading}>
        {translate('componentProps.authsetting.oauthProviders.editMode.cancel', 'Cancel')}
      </button>
      <button type="button" onClick={() => onSave()} className="cx-btn cx-btn--primary" disabled={loading}>
        <Save size={13} />
        {loading
          ? translate('componentProps.authsetting.oauthProviders.editMode.saving', 'Saving...')
          : translate('componentProps.authsetting.oauthProviders.editMode.save', 'Save')}
      </button>
    </div>
  </div>
);

export default ProviderEditForm;
