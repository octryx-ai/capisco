import React from 'react';
import { propertyOptions } from '../../system/Tenants/tenantKeyProperties';
import TenantTableRules from './TenantTableRules';
import { CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';

export default function DataSourceTenantFields({ formData, handleChange, tenantColumns, tenantKeyProperties, dataSourceId, t }) {
  // Match unquoted column names regardless of the database's casing.
  const selectedColumn = formData.tenantColumn || '';
  const columnSelection = tenantColumns || [];
  const columnNotInSource = selectedColumn && !columnSelection.some(column => column.name.toLowerCase() === selectedColumn.toLowerCase());

  return (
    <>
      {/* Tenant separation: applies to EVERY query against this source */}
      {(formData.sourceType === 'DATABASE' || formData.sourceType === 'EXTERNAL_DATABASE') && (
        <CxDialogSection
          title={t('datasource.tenantTitle', { defaultValue: 'Tenant separation' })}
          help={t('datasource.tenantHelp', {
            defaultValue:
              'Which column of this source carries the tenant? The server then appends "column IN (tenants the signed-in user may see)" to every query on this source — on pages and in workflows alike. Scheduled and queue-driven runs have no signed-in user and stay unfiltered.'
          })}
        >
          <CxFieldGrid>
            <CxField label={t('datasource.tenantColumn', { defaultValue: 'Tenant column' })} htmlFor="tenantColumn">
              {/* Allow a column outside the suggested schema because queries can address other schemas. Flag unfamiliar names while permitting entry. */}
              <input
                type="text"
                id="tenantColumn"
                name="tenantColumn"
                list="tenantColumnCandidates"
                autoComplete="off"
                value={formData.tenantColumn || ''}
                onChange={handleChange}
                className="cx-dlg-input"
              />
              <datalist id="tenantColumnCandidates">
                {columnSelection.map(column => (
                  <option
                    key={column.name}
                    value={column.name}
                    label={t('datasource.tenantColumnOption', {
                      defaultValue: 'in {{tables}} tables',
                      tables: column.tables
                    })}
                  />
                ))}
              </datalist>
              {/* Four cases, four sentences: it is still being read, it
                  could not be read, there is no connection yet - or
                  suggestions are ready. "Not readable" while loading
                  would simply be wrong. */}
              <span className="cx-dlg-field__help">
                {!dataSourceId
                  ? t('datasource.tenantColumnsAfterSave', {
                      defaultValue: 'Save the connection first, then the columns of this source are offered here for selection.'
                    })
                  : tenantColumns === null
                    ? t('datasource.tenantColumnsLoading', { defaultValue: 'Reading the columns of this source…' })
                    : tenantColumns.length === 0
                      ? t('datasource.tenantColumnsUnreadable', { defaultValue: 'The columns of this source could not be read — please type the column name.' })
                      : t('datasource.tenantColumnsAvailable', {
                          defaultValue:
                            'The columns of this source are offered for selection, the most widespread first — a tenant column appears in many tables.'
                        })}
              </span>
              {/* A typo looks like a column name and still filters
                  nothing. So check whether the column exists. */}
              {columnNotInSource && tenantColumns && tenantColumns.length > 0 && (
                <span className="cx-dlg-field__warn">
                  {t('datasource.tenantColumnUnknown', {
                    defaultValue:
                      'This source has no column "{{name}}" in schema {{schema}}. Fine if the queries address another schema — otherwise it is a typo.',
                    name: selectedColumn,
                    schema: formData.schema || '—'
                  })}
                </span>
              )}
            </CxField>
            <CxField
              label={t('datasource.tenantKeyKind', { defaultValue: 'Tenant key' })}
              htmlFor="tenantKeyKind"
              help={t('datasource.tenantKeyKindHelp', {
                defaultValue:
                  'Which tenant number the column carries: the data id, or the value of a tenant property. "No tenant data" declares that this source holds nothing tenant-specific, so users restricted to some tenants may read it unfiltered.'
              })}
            >
              <select id="tenantKeyKind" name="tenantKeyKind" value={formData.tenantKeyKind || ''} onChange={handleChange} className="cx-dlg-input">
                <option value="">{t('datasource.tenantKeyKindDefault', { defaultValue: 'Data id (default)' })}</option>
                <option value="PROPERTY">{t('datasource.tenantKeyKindProperty', { defaultValue: 'Tenant property…' })}</option>
                <option value="NO_TENANT">{t('datasource.tenantKeyKindFree', { defaultValue: 'No tenant data (reference data, catalogue)' })}</option>
              </select>
            </CxField>
            {formData.tenantKeyKind === 'PROPERTY' && (
              <CxField
                label={t('datasource.tenantKeyProperty', { defaultValue: 'Tenant property' })}
                htmlFor="tenantKeyProperty"
                help={t('datasource.tenantKeyPropertyHelp', {
                  defaultValue:
                    'The tenant column carries the value each tenant holds for this property. A tenant without its own value sees no rows of this source — values are not inherited from the parent tenant for this.'
                })}
              >
                <select
                  id="tenantKeyProperty"
                  name="tenantKeyProperty"
                  value={formData.tenantKeyProperty || ''}
                  onChange={handleChange}
                  className="cx-dlg-input"
                >
                  <option value="">{t('datasource.tenantKeyPropertyChoose', { defaultValue: 'Choose a tenant property' })}</option>
                  {propertyOptions(
                    tenantKeyProperties,
                    formData.tenantKeyProperty,
                    t('datasource.tenantKeyPropertyUnknown', { defaultValue: 'not defined' })
                  ).map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </CxField>
            )}
          </CxFieldGrid>
          {/* Empty is allowed - but never unnoticed: without a column
              there is no separation, and that has to be stated on save. */}
          {!formData.tenantColumn && formData.tenantKeyKind !== 'NO_TENANT' && (
            <Notice tone="warn">
              {t('datasource.tenantColumnEmptyRestricted', {
                defaultValue:
                  'No tenant column: users restricted to some tenants are refused on this source. Pick the column above, or declare "No tenant data" if the source holds nothing tenant-specific.'
              })}
            </Notice>
          )}

          {/* The column above applies to tables that carry it. What
              applies to the rest is stated per table beside it - otherwise
              exactly those run unfiltered that know their tenant only via
              a parent record (comments, logs). */}
          {formData.tenantColumn && (
            <>
              <h4 className="cx-dlg-section__title" style={{ marginTop: 6 }}>
                {t('datasource.tenantRulesTitle', { defaultValue: 'Tables without that column' })}
              </h4>
              <TenantTableRules dataSourceId={dataSourceId} tenantColumn={formData.tenantColumn} />
            </>
          )}
        </CxDialogSection>
      )}
    </>
  );
}
