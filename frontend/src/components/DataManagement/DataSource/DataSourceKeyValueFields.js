import React from 'react';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';

export default function DataSourceKeyValueFields({ formData, handleChange, t, setFormData, cloudAccounts }) {
  return (
    <>
      {/* Redis / DynamoDB connection fields */}
      {formData.sourceType === 'REDIS' && (
        <CxFieldGrid cols={3}>
          <CxField label="Host" required>
            <input type="text" name="host" required value={formData.host} onChange={handleChange} placeholder="localhost" className="cx-dlg-input" />
          </CxField>
          <CxField label="Port" required>
            <input type="number" name="port" required value={formData.port} onChange={handleChange} placeholder="6379" className="cx-dlg-input" />
          </CxField>
          <CxField label={t('datasource.redisDbIndex', { defaultValue: 'DB index (optional)' })}>
            <input type="number" name="database" value={formData.database} onChange={handleChange} placeholder="0" className="cx-dlg-input" />
          </CxField>
          <CxField span={2} label={t('datasource.redisPassword', { defaultValue: 'Password (optional, stored encrypted)' })}>
            <input type="password" name="password" value={formData.password} onChange={handleChange} autoComplete="new-password" className="cx-dlg-input" />
          </CxField>
        </CxFieldGrid>
      )}
      {formData.sourceType === 'DYNAMODB' && (
        <CxFieldGrid>
          <CxField
            span={2}
            label={t('datasource.ddbCloudAccount', { defaultValue: 'AWS account (optional)' })}
            help={t('datasource.ddbCloudAccountHelp', {
              defaultValue:
                'A cloud account provides region and credentials centrally (also for SQS in workflows). Manage accounts under Data Management → Cloud Accounts.'
            })}
          >
            <select
              value={formData.additionalParameters?.cloudAccountId || ''}
              onChange={e =>
                setFormData(prev => {
                  const params = { ...prev.additionalParameters };
                  if (e.target.value) {
                    params.cloudAccountId = e.target.value;
                  } else {
                    delete params.cloudAccountId;
                  }
                  return { ...prev, additionalParameters: params };
                })
              }
              className="cx-dlg-input"
            >
              <option value="">{t('datasource.ddbCloudAccountNone', { defaultValue: 'No account — use the fields below / default chain' })}</option>
              {(cloudAccounts || []).map(acc => (
                <option key={acc.id} value={String(acc.id)}>
                  {acc.name} (
                  {acc.authMode === 'STATIC'
                    ? t('cloud.authStaticShort', { defaultValue: 'static keys' })
                    : t('cloud.authChainShort', { defaultValue: 'default chain / IRSA' })}
                  {acc.region ? `, ${acc.region}` : ''})
                </option>
              ))}
            </select>
          </CxField>
          <CxField
            label={t('datasource.ddbEndpoint', { defaultValue: 'Endpoint host (empty = AWS standard endpoint)' })}
            help={t('datasource.ddbEndpointHelp', { defaultValue: 'VPC endpoints use https/443 automatically; localhost uses http/8000 (dynamodb-local).' })}
          >
            <input type="text" name="host" value={formData.host} onChange={handleChange} className="cx-dlg-input" />
          </CxField>
          <CxField label={t('datasource.ddbPort', { defaultValue: 'Endpoint port (optional)' })}>
            <input
              type="number"
              name="port"
              value={formData.port}
              onChange={handleChange}
              placeholder="443 (AWS/VPCE) / 8000 (local)"
              className="cx-dlg-input"
            />
          </CxField>
          {!formData.additionalParameters?.cloudAccountId && (
            <>
              <CxField label={t('datasource.ddbRegion', { defaultValue: 'Region' })}>
                <input
                  type="text"
                  value={formData.additionalParameters?.region || ''}
                  onChange={e =>
                    setFormData(prev => ({
                      ...prev,
                      additionalParameters: { ...prev.additionalParameters, region: e.target.value }
                    }))
                  }
                  className="cx-dlg-input"
                />
              </CxField>
              <CxField
                label={t('datasource.ddbAccessKey', { defaultValue: 'Access Key ID (optional)' })}
                help={t('datasource.ddbAccessKeyHelp', {
                  defaultValue:
                    'Empty = default credential chain: IRSA service-account role in the cluster, AWS profile/environment locally. Static keys are for testing only.'
                })}
              >
                <input type="text" name="username" value={formData.username} onChange={handleChange} className="cx-dlg-input" />
              </CxField>
              <CxField span={2} label={t('datasource.ddbSecretKey', { defaultValue: 'Secret Access Key (stored encrypted)' })}>
                <input type="password" name="password" value={formData.password} onChange={handleChange} autoComplete="new-password" className="cx-dlg-input" />
              </CxField>
            </>
          )}
          {formData.additionalParameters?.cloudAccountId && (
            <div className="cx-dlg-field--full">
              <Notice tone="info">
                {t('datasource.ddbCloudAccountActive', {
                  defaultValue: 'Region and credentials come from the selected cloud account. Endpoint host/port still apply (e.g. your VPC endpoint).'
                })}
              </Notice>
            </div>
          )}
        </CxFieldGrid>
      )}
    </>
  );
}
