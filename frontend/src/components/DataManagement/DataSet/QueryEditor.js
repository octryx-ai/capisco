import React, { useState, useEffect } from 'react';
import { Loader2, CheckCircle } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxField } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';
import './datasetDialog.css';

const QueryEditor = ({ query: queryProp, value, onChange, onValidate, validationResult, isValidating }) => {
  const { translate } = useDynamicTranslation('componentDataset');
  // DatasetForm hands the SQL in as `value`; `query` stays for other callers.
  // Reading only `query` left the editor empty when an existing dataset was opened.
  const query = queryProp ?? value;
  const [localQuery, setLocalQuery] = useState(query || '');

  // Update local query when prop changes
  useEffect(() => {
    setLocalQuery(query || '');
  }, [query]);

  const handleChange = (e) => {
    const newQuery = e.target.value;
    setLocalQuery(newQuery);
    onChange(newQuery);
  };

  const handleValidate = () => {
    if (localQuery.trim()) {
      onValidate(localQuery);
    }
  };

  return (
    <div className="cx-dlg-section">
      {/* The section around it already carries the title; the label is read out. */}
      <CxField>
        <textarea
          id="query"
          aria-label={translate('componentProps.dataset.form.query.title', 'Define SQL Query')}
          value={localQuery}
          onChange={handleChange}
          rows={8}
          className="cx-dlg-input cx-dlg-input--mono"
          placeholder={translate('componentProps.dataset.query.placeholder', 'SELECT * FROM table_name')}
        />
      </CxField>

      {/* Validation result */}
      {validationResult && (
        <Notice tone={validationResult.valid ? 'ok' : 'danger'} role={validationResult.valid ? undefined : 'alert'}>
          {validationResult.valid
            ? translate('componentProps.dataset.query.success', 'Query is valid and columns have been loaded.')
            : validationResult.message || translate('componentProps.dataset.query.invalid', 'Query is invalid.')}
        </Notice>
      )}

      <div className="cx-dlg-actions">
        <button
          type="button"
          onClick={handleValidate}
          disabled={isValidating || !localQuery.trim()}
          className="cx-btn"
        >
          {isValidating ? (
            <>
              <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />
              {translate('componentProps.dataset.query.validating', 'Validating...')}
            </>
          ) : (
            <>
              <CheckCircle size={13} aria-hidden="true" />
              {translate('componentProps.dataset.query.validate', 'Validate & Load Columns')}
            </>
          )}
        </button>
      </div>

      {/* SQL Tips */}
      <Notice tone="info" title={translate('componentProps.dataset.query.tips.title', 'SQL Query Tips:')}>
        <ul className="dataset-wizard-tips">
          <li>{translate('componentProps.dataset.query.tips.1', 'Use qualified column names or aliases to avoid ambiguity')}</li>
          <li>{translate('componentProps.dataset.query.tips.2', 'Include joins to combine data from multiple tables')}</li>
          <li>{translate('componentProps.dataset.query.tips.3', 'Use WHERE clauses to filter data')}</li>
          <li>{translate('componentProps.dataset.query.tips.4', 'Apply GROUP BY for aggregations')}</li>
        </ul>
      </Notice>
    </div>
  );
};

export default QueryEditor;
