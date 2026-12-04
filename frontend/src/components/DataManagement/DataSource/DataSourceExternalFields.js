import React from 'react';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';
import { AUTH_TYPES } from './dataSourceOptions';

export default function DataSourceExternalFields({ formData, handleChange, secretInput, keepHint }) {
  return (
    <>
      {/* External Database Configuration */}
      {formData.sourceType === 'EXTERNAL_DATABASE' && (
        <CxFieldGrid>
            {/* Base URL */}
            <CxField label="Base URL" htmlFor="baseUrl" required>
              <input
                type="url"
                id="baseUrl"
                name="baseUrl"
                required={formData.sourceType === 'EXTERNAL_DATABASE'}
                value={formData.baseUrl}
                onChange={handleChange}
                className="cx-dlg-input"
                placeholder="https://db.example.com"
              />
            </CxField>

            {/* Auth Type */}
            <CxField label="Authentication Type" htmlFor="authType" required>
              <select
                id="authType"
                name="authType"
                required={formData.sourceType === 'EXTERNAL_DATABASE'}
                value={formData.authType}
                onChange={handleChange}
                className="cx-dlg-input"
              >
                <option value="">Select auth type</option>
                {AUTH_TYPES.map((auth) => (
                  <option key={auth.value} value={auth.value}>
                    {auth.name}
                  </option>
                ))}
              </select>
            </CxField>

            {/* API Key */}
            {(formData.authType === 'API_KEY' || formData.authType === 'BEARER_TOKEN' || formData.authType === 'OAUTH2') && (
              <CxField label="API Key" htmlFor="apiKey" required help={keepHint}>
                {secretInput({
                  id: 'apiKey',
                  name: 'apiKey',
                  required: formData.authType === 'API_KEY' || formData.authType === 'BEARER_TOKEN' || formData.authType === 'OAUTH2',
                  value: formData.apiKey,
                  placeholder: 'Enter API key',
                })}
              </CxField>
            )}

            {/* API Secret - Only for OAuth2 */}
            {formData.authType === 'OAUTH2' && (
              <CxField label="API Secret" htmlFor="apiSecret" required help={keepHint}>
                {secretInput({
                  id: 'apiSecret',
                  name: 'apiSecret',
                  required: formData.authType === 'OAUTH2',
                  value: formData.apiSecret,
                  placeholder: 'Enter API secret',
                })}
              </CxField>
            )}

            {/* Username - Only for Basic Auth */}
            {formData.authType === 'BASIC_AUTH' && (
              <CxField label="Username" htmlFor="username" required>
                <input
                  type="text"
                  id="username"
                  name="username"
                  required={formData.authType === 'BASIC_AUTH'}
                  value={formData.username}
                  onChange={handleChange}
                  className="cx-dlg-input"
                  placeholder="Enter username"
                />
              </CxField>
            )}

            {/* Password - Only for Basic Auth */}
            {formData.authType === 'BASIC_AUTH' && (
              <CxField label="Password" htmlFor="password" required help={keepHint}>
                {secretInput({
                  id: 'password',
                  name: 'password',
                  required: formData.authType === 'BASIC_AUTH',
                  value: formData.password,
                  placeholder: 'Enter password',
                })}
              </CxField>
            )}
        </CxFieldGrid>
      )}

      {/* EXTERNAL_DATABASE: where the backend connects to (it queries the source directly) */}
      {formData.sourceType === 'EXTERNAL_DATABASE' && (
        <CxFieldGrid>
          <CxField label="Host" htmlFor="externalHost">
            <input type="text" id="externalHost" name="host" value={formData.host || ''} onChange={handleChange}
              className="cx-dlg-input" placeholder="localhost or IP address" />
          </CxField>
          <CxField label="Port" htmlFor="externalPort">
            <input type="number" id="externalPort" name="port" value={formData.port || ''} onChange={handleChange}
              className="cx-dlg-input" />
          </CxField>
          <CxField label="Database" htmlFor="externalDatabase">
            <input type="text" id="externalDatabase" name="database" value={formData.database || ''} onChange={handleChange}
              className="cx-dlg-input" />
          </CxField>
          <CxField label="Schema" htmlFor="externalSchema">
            <input type="text" id="externalSchema" name="schema" value={formData.schema || ''} onChange={handleChange}
              className="cx-dlg-input" />
          </CxField>
          {formData.authType !== 'BASIC_AUTH' && (
            <>
              <CxField label="Username" htmlFor="externalUsername">
                <input type="text" id="externalUsername" name="username" value={formData.username || ''} onChange={handleChange}
                  className="cx-dlg-input" />
              </CxField>
              <CxField label="Password" htmlFor="externalPassword" help={keepHint}>
                {secretInput({
                  id: 'externalPassword',
                  name: 'password',
                  value: formData.password || '',
                  placeholder: '••••••••',
                })}
              </CxField>
            </>
          )}
        </CxFieldGrid>
      )}
    </>
  );
}
