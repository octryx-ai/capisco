import useDataSourceForm from './useDataSourceForm';
import DataSourceKeyValueFields from './DataSourceKeyValueFields';
import DataSourceExternalFields from './DataSourceExternalFields';
import DataSourceJdbcFields from './DataSourceJdbcFields';
import DataSourceTenantFields from './DataSourceTenantFields';
import DataSourceParameters from './DataSourceParameters';
import { COMMON_DRIVERS, SOURCE_TYPES } from './dataSourceOptions';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Plus, Check, Database, PlayCircle, Loader2 } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';
import './dataSourceDialog.css';

const DataSourceForm = ({ isOpen, onClose, dataSourceId }) => {
  const { t } = useTranslation();
  useDynamicTranslation(); // registers the translation namespace
  const {
    isLoading,
    isTesting,
    error,
    showPassword,
    setShowPassword,
    testResult,
    paramKey,
    setParamKey,
    paramValue,
    setParamValue,
    cloudAccounts,
    tenantColumns,
    tenantKeyProperties,
    formData,
    setFormData,
    handleChange,
    handleAddParameter,
    handleRemoveParameter,
    handleTestConnection,
    handleSubmit
  } = useDataSourceForm({ isOpen, onClose, dataSourceId });

  if (!isOpen) return null;

  // A secret field with the show/hide toggle beside it.
  const secretInput = props => (
    <div className="cx-dlg-field__row">
      <input {...props} type={showPassword ? 'text' : 'password'} onChange={handleChange} className="cx-dlg-input" />
      <button
        type="button"
        onClick={() => setShowPassword(!showPassword)}
        className="cx-btn cx-btn--icon"
        aria-label={showPassword ? t('adminDialog.hideSecret', { defaultValue: 'Hide' }) : t('adminDialog.showSecret', { defaultValue: 'Show' })}
      >
        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
  const keepHint = dataSourceId ? '(leave empty to keep unchanged)' : undefined;

  return (
    <CxDialog
      onClose={() => onClose(false)}
      size="lg"
      titleId="datasourceform-dialog-title"
      icon={<Database />}
      title={
        dataSourceId ? t('adminDialog.dsEditTitle', { defaultValue: 'Edit Data Source' }) : t('adminDialog.dsAddTitle', { defaultValue: 'Add New Data Source' })
      }
      closeLabel={t('adminDialog.close', { defaultValue: 'Close' })}
      onSubmit={handleSubmit}
      error={error}
      footerStart={
        <button type="button" onClick={handleTestConnection} disabled={isLoading || isTesting} className="cx-btn">
          {isTesting ? (
            <>
              <Loader2 size={13} className="cx-dlg-spin" />
              {t('adminDialog.testing', { defaultValue: 'Testing...' })}
            </>
          ) : (
            <>
              <PlayCircle size={13} />
              {t('adminDialog.testConnection', { defaultValue: 'Test Connection' })}
            </>
          )}
        </button>
      }
      footer={
        <>
          <button type="button" onClick={() => onClose(false)} disabled={isLoading} className="cx-btn">
            {t('adminDialog.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="submit" disabled={isLoading || isTesting} className="cx-btn cx-btn--primary">
            {isLoading ? (
              <>
                <Loader2 size={13} className="cx-dlg-spin" />
                {t('adminDialog.saving', { defaultValue: 'Saving...' })}
              </>
            ) : dataSourceId ? (
              <>
                <Check size={13} />
                {t('adminDialog.update', { defaultValue: 'Update' })}
              </>
            ) : (
              <>
                <Plus size={13} />
                {t('adminDialog.create', { defaultValue: 'Create' })}
              </>
            )}
          </button>
        </>
      }
    >
      {/* Data Source Type Selection */}
      <CxDialogSection title={t('adminDialog.dsType', { defaultValue: 'Data Source Type' })}>
        <div className="admin-dialog-ds-types" role="radiogroup">
          {SOURCE_TYPES.map(({ value, id, Icon, title, help }) => (
            <label key={value} htmlFor={id} className={`admin-dialog-ds-type${formData.sourceType === value ? ' admin-dialog-ds-type--on' : ''}`}>
              <input type="radio" id={id} name="sourceType" value={value} checked={formData.sourceType === value} onChange={handleChange} />
              <Icon size={15} className="admin-dialog-ds-type__icon" aria-hidden="true" />
              <span className="admin-dialog-ds-type__text">
                <span className="admin-dialog-ds-type__title">{title}</span>
                <span className="admin-dialog-ds-type__help">{help}</span>
              </span>
            </label>
          ))}
        </div>
      </CxDialogSection>

      <CxDialogSection title={t('adminDialog.dsConnection', { defaultValue: 'Connection' })}>
        <CxFieldGrid>
          {/* Name */}
          <CxField label="Name" htmlFor="name" required>
            <input type="text" id="name" name="name" required value={formData.name} onChange={handleChange} className="cx-dlg-input" />
          </CxField>

          {/* Driver Class - DATABASE, and EXTERNAL_DATABASE: the backend connects to it directly */}
          {(formData.sourceType === 'DATABASE' || formData.sourceType === 'EXTERNAL_DATABASE') && (
            <CxField label="Driver Class" htmlFor="driverClass" required>
              <select
                id="driverClass"
                name="driverClass"
                required={formData.sourceType === 'DATABASE'}
                value={formData.driverClass}
                onChange={handleChange}
                className="cx-dlg-input"
              >
                <option value="">Select a driver</option>
                {COMMON_DRIVERS.map(driver => (
                  <option key={driver.value} value={driver.value}>
                    {driver.name} ({driver.value})
                  </option>
                ))}
              </select>
            </CxField>
          )}

          {/* External Database Name - Only for EXTERNAL_DATABASE type */}
          {formData.sourceType === 'EXTERNAL_DATABASE' && (
            <CxField label="External Database Name" htmlFor="externalDatabaseName" required help="Enter the name/identifier for your external database">
              <input
                type="text"
                id="externalDatabaseName"
                name="externalDatabaseName"
                required={formData.sourceType === 'EXTERNAL_DATABASE'}
                value={formData.externalDatabaseName}
                onChange={handleChange}
                className="cx-dlg-input"
                placeholder=""
              />
            </CxField>
          )}
          {formData.sourceType === 'EXTERNAL_DATABASE' && (
            <CxField label="API Category" htmlFor="externalApiCategory" required help="Choose SQL for query endpoints; Key-Value for Redis/DynamoDB style.">
              <select id="externalApiCategory" name="externalApiCategory" value={formData.externalApiCategory} onChange={handleChange} className="cx-dlg-input">
                <option value="SQL">SQL</option>
                <option value="KEY_VALUE">Key-Value</option>
              </select>
            </CxField>
          )}
        </CxFieldGrid>

        <DataSourceKeyValueFields formData={formData} handleChange={handleChange} t={t} setFormData={setFormData} cloudAccounts={cloudAccounts} />

        <DataSourceExternalFields formData={formData} handleChange={handleChange} secretInput={secretInput} keepHint={keepHint} />

        <DataSourceJdbcFields formData={formData} handleChange={handleChange} keepHint={keepHint} secretInput={secretInput} />

        {/* Staging: keep this source on this installation only */}
        <label className="cx-dlg-check cx-dlg-check--top" htmlFor="localOnly">
          <input type="checkbox" id="localOnly" name="localOnly" checked={!!formData.localOnly} onChange={handleChange} />
          <span>
            <span className="cx-dlg-strong">Local only</span> - not exported by the staging (nor what stands on it); environments synchronised with mirror
            remove it.
          </span>
        </label>
      </CxDialogSection>

      {/* Trino as the platform runs it: token file and impersonation */}
      {formData.sourceType === 'DATABASE' && (formData.driverClass || '').toLowerCase().includes('trino') && (
        <CxDialogSection title={t('datasource.trinoTitle', { defaultValue: 'Trino sign-in' })}>
          <CxField
            label={t('datasource.tokenFile', { defaultValue: 'Token file' })}
            htmlFor="tokenFile"
            help={t('datasource.tokenFileHelp', {
              defaultValue:
                'A JWT in this file replaces user and password. It is read anew for every connection, so a token the platform renews hourly is picked up without a restart. Needs TLS (SSL=true).'
            })}
          >
            <input
              type="text"
              id="tokenFile"
              name="tokenFile"
              value={formData.tokenFile || ''}
              onChange={handleChange}
              placeholder="/etc/trino-token/token"
              className="cx-dlg-input cx-dlg-input--mono"
            />
          </CxField>
          <label className="cx-dlg-check cx-dlg-check--top" htmlFor="impersonateUser">
            <input type="checkbox" id="impersonateUser" name="impersonateUser" checked={!!formData.impersonateUser} onChange={handleChange} />
            <span>
              {t('datasource.impersonateUser', {
                defaultValue:
                  "Query as the signed-in user - Trino's own rules (row filters, read-only) then apply per user. Runs without a signed-in user (workflows, scheduled jobs, the connection test) query as the token's principal."
              })}
            </span>
          </label>
        </CxDialogSection>
      )}

      <DataSourceTenantFields
        formData={formData}
        handleChange={handleChange}
        tenantColumns={tenantColumns}
        tenantKeyProperties={tenantKeyProperties}
        dataSourceId={dataSourceId}
        t={t}
      />

      {/* Additional Parameters Section */}
      <DataSourceParameters
        t={t}
        formData={formData}
        handleRemoveParameter={handleRemoveParameter}
        paramKey={paramKey}
        setParamKey={setParamKey}
        paramValue={paramValue}
        setParamValue={setParamValue}
        handleAddParameter={handleAddParameter}
      />

      {/* Test Result Display */}
      {testResult && (
        <Notice
          tone={testResult.success ? 'ok' : 'danger'}
          title={
            testResult.message ||
            (testResult.success
              ? t('datasource.testOk', { defaultValue: 'Connection successful' })
              : t('datasource.testFailed', { defaultValue: 'Connection failed' }))
          }
        >
          {testResult.success && (testResult.databaseProductName || Array.isArray(testResult.tables) || testResult.pong) ? (
            <>
              {testResult.databaseProductName && (
                <span style={{ display: 'block' }}>
                  {testResult.databaseProductName} {testResult.databaseProductVersion}
                </span>
              )}
              {Array.isArray(testResult.tables) && (
                <span style={{ display: 'block' }}>
                  {t('datasource.tablesFound', { defaultValue: 'Tables' })}:{' '}
                  {testResult.tables.length > 0 ? testResult.tables.join(', ') : t('datasource.noTables', { defaultValue: 'none found' })}
                </span>
              )}
              {testResult.pong && <span style={{ display: 'block' }}>PING → {testResult.pong}</span>}
            </>
          ) : undefined}
        </Notice>
      )}
    </CxDialog>
  );
};

export default DataSourceForm;
