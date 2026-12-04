import React from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import TableSelector from './TableSelector';
import QueryEditor from './QueryEditor';
import { CxDialogSection } from '../../ui/CxDialog';

export default function DatasetSelectionStep({
  formData,
  translate,
  fetchTablesForDataSource,
  fetchTablesForMultipleDataSources,
  isLoadingTables,
  tables,
  selectedTable,
  handleTableSelect,
  handleQueryChange,
  validateQuery,
  isValidatingQuery,
  queryValidationResult,
  isLoadingColumns,
  columns
}) {
  return (
    <>
      <CxDialogSection
        title={
          formData.type === 'STATIC'
            ? translate('componentProps.dataset.form.sourceSelection.table', 'Select Table')
            : translate('componentProps.dataset.form.sourceSelection.virtual', 'Define SQL Query')
        }
        actions={
          formData.type === 'STATIC' && (
            <button
              type="button"
              onClick={() => {
                const dataSourceIds =
                  formData.dataSourceIds && formData.dataSourceIds.length > 0 ? formData.dataSourceIds : formData.dataSourceId ? [formData.dataSourceId] : [];

                if (dataSourceIds.length === 1) {
                  fetchTablesForDataSource(dataSourceIds[0]);
                } else if (dataSourceIds.length > 1) {
                  fetchTablesForMultipleDataSources(dataSourceIds);
                }
              }}
              disabled={isLoadingTables || (formData.dataSourceIds.length === 0 && !formData.dataSourceId)}
              className="cx-btn"
            >
              {isLoadingTables ? (
                <>
                  <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />
                  {translate('componentProps.dataset.form.loading', 'Loading...')}
                </>
              ) : (
                <>
                  <RefreshCw size={13} aria-hidden="true" />
                  {formData.dataSourceIds.length > 1
                    ? translate('componentProps.dataset.form.button.refresh.common_tables', 'Refresh Common Tables')
                    : translate('componentProps.dataset.form.button.refresh.tables', 'Refresh Tables')}
                </>
              )}
            </button>
          )
        }
      >
        {formData.type === 'STATIC' ? (
          <TableSelector tables={tables} isLoading={isLoadingTables} selectedTable={selectedTable} onSelect={handleTableSelect} />
        ) : (
          <QueryEditor
            value={formData.query}
            onChange={handleQueryChange}
            onValidate={validateQuery}
            isValidating={isValidatingQuery}
            validationResult={queryValidationResult}
          />
        )}
      </CxDialogSection>

      <CxDialogSection
        title={translate('componentProps.dataset.form.columns.available', 'Available Columns')}
        actions={
          isLoadingColumns && (
            <span className="cx-dlg-field__help cx-dlg-field__row">
              <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />
              {translate('componentProps.dataset.form.columns.loading', 'Loading columns...')}
            </span>
          )
        }
      >
        {columns.length > 0 ? (
          <div className="dataset-wizard-tablewrap dataset-wizard-tablewrap--max">
            <table className="cx-dlg-table">
              <thead>
                <tr>
                  <th scope="col">{translate('componentProps.dataset.form.columns.header.name', 'Name')}</th>
                  <th scope="col">{translate('componentProps.dataset.form.columns.header.type', 'Type')}</th>
                </tr>
              </thead>
              <tbody>
                {columns.slice(0, 30).map((column, idx) => (
                  <tr key={idx}>
                    <td className="cx-dlg-strong">{column.name}</td>
                    <td>
                      <span className="cx-chip">{column.dataType}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {columns.length > 30 && (
              <div className="dataset-wizard-tablefoot">
                {translate('componentProps.dataset.form.columns.preview', 'Showing 30 of {count} columns. All columns can be managed in the next step.', {
                  count: columns.length
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="dataset-wizard-list">
            <div className="dataset-wizard-list__state">
              {formData.type === 'STATIC'
                ? translate('componentProps.dataset.form.columns.empty.table', 'Select a table to view its columns')
                : translate('componentProps.dataset.form.columns.empty.query', 'Validate your query to view available columns')}
            </div>
          </div>
        )}
      </CxDialogSection>
    </>
  );
}
