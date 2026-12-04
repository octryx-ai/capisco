import React from 'react';
import { Table, Code, RefreshCw } from 'lucide-react';
import { CxDialogSection, CxField } from '../../ui/CxDialog';

export default function DatasetDetailsStep({
  translate,
  nameTouched,
  formData,
  handleChange,
  setNameTouched,
  fetchDataSources,
  dataSources,
  handleMultipleDataSourceChange
}) {
  return (
    <>
      <CxDialogSection title={translate('componentProps.dataset.form.stepLabels.details', 'Basic Info')}>
        <CxField
          label={translate('componentProps.dataset.form.field.name', 'Dataset Name')}
          htmlFor="name"
          required
          error={nameTouched && !formData.name.trim() ? translate('datasetEditor.nameRequired', 'Enter a name for the dataset.') : undefined}
        >
          <input
            type="text"
            id="name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            onBlur={() => setNameTouched(true)}
            aria-invalid={nameTouched && !formData.name.trim() ? true : undefined}
            className="cx-dlg-input"
            placeholder={translate('componentProps.dataset.form.placeholder.name', 'My Dataset')}
            required
          />
        </CxField>

        <CxField label={translate('componentProps.dataset.form.field.description', 'Description')} htmlFor="description">
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleChange}
            rows={3}
            className="cx-dlg-input"
            placeholder={translate('componentProps.dataset.form.placeholder.description', 'Optional description for this dataset')}
          />
        </CxField>

        <CxField label={translate('componentProps.dataset.form.field.type', 'Dataset Type')} required>
          <div className="dataset-wizard-options">
            <button
              type="button"
              className="dataset-wizard-option"
              aria-pressed={formData.type === 'STATIC'}
              onClick={() => handleChange({ target: { name: 'type', value: 'STATIC' } })}
            >
              <Table size={16} aria-hidden="true" />
              <span>
                <span className="dataset-wizard-option__title">{translate('componentProps.dataset.form.type.static', 'Static')}</span>
                <span className="dataset-wizard-option__desc">
                  {translate('componentProps.dataset.form.type.static.desc', 'Use an existing database table')}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="dataset-wizard-option"
              aria-pressed={formData.type === 'VIRTUAL'}
              onClick={() => handleChange({ target: { name: 'type', value: 'VIRTUAL' } })}
            >
              <Code size={16} aria-hidden="true" />
              <span>
                <span className="dataset-wizard-option__title">{translate('componentProps.dataset.form.type.virtual', 'Virtual')}</span>
                <span className="dataset-wizard-option__desc">{translate('componentProps.dataset.form.type.virtual.desc', 'Define a custom SQL query')}</span>
              </span>
            </button>
          </div>
        </CxField>
      </CxDialogSection>

      <CxDialogSection
        title={translate('componentProps.dataset.form.field.datasource', 'Data Source')}
        help={translate(
          'componentProps.dataset.form.help.datasource_selection',
          'Select one or more data sources. Multiple sources will be queried in parallel and results combined.'
        )}
        actions={
          <button
            type="button"
            onClick={fetchDataSources}
            className="cx-btn"
            title={translate('componentProps.dataset.form.button.refresh.datasources', 'Refresh data sources')}
          >
            <RefreshCw size={13} aria-hidden="true" />
            {translate('componentProps.dataset.form.button.refresh', 'Refresh')}
          </button>
        }
      >
        <div className="dataset-wizard-list">
          {dataSources.map(ds => (
            <label key={ds.id} htmlFor={`datasource-${ds.id}`} className="dataset-wizard-list__row cx-dlg-check">
              <input
                type="checkbox"
                id={`datasource-${ds.id}`}
                checked={formData.dataSourceIds.includes(ds.id.toString())}
                onChange={e => {
                  if (e.target.checked) {
                    // Add to selection
                    const newSelection = [...formData.dataSourceIds, ds.id.toString()];
                    handleMultipleDataSourceChange(newSelection);
                  } else {
                    // Remove from selection
                    const newSelection = formData.dataSourceIds.filter(id => id !== ds.id.toString());
                    handleMultipleDataSourceChange(newSelection);
                  }
                }}
              />
              <span className="cx-dlg-strong">{ds.name}</span>
              <span className="cx-dlg-muted">({ds.sourceType === 'EXTERNAL_DATABASE' ? 'External' : 'Internal'})</span>
            </label>
          ))}
        </div>
        {formData.dataSourceIds.length > 0 ? (
          <span className="cx-dlg-field__help">
            {translate('componentProps.dataset.form.selected_datasources', 'Selected: {{count}} data source(s)', { count: formData.dataSourceIds.length })}
          </span>
        ) : (
          nameTouched && (
            <span className="cx-dlg-field__error" role="alert">
              {translate('datasetEditor.sourceRequired', 'Select at least one data source.')}
            </span>
          )
        )}
      </CxDialogSection>
    </>
  );
}
