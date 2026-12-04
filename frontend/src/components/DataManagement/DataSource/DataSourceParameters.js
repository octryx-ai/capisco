import React from 'react';
import { Plus, X } from 'lucide-react';
import { CxDialogSection } from '../../ui/CxDialog';

const ParameterTag = ({ paramKey, paramValue, onRemove }) => {
  return (
    <span className="cx-dlg-token cx-dlg-mono">
      <span className="cx-dlg-strong">{paramKey}</span>
      <span className="cx-dlg-muted">=</span>
      <span>{paramValue}</span>
      <button
        type="button"
        onClick={() => onRemove(paramKey)}
        className="cx-dlg-token__x"
        aria-label={paramKey}
      >
        <X size={12} />
      </button>
    </span>
  );
};

export default function DataSourceParameters({ t, formData, handleRemoveParameter, paramKey, setParamKey, paramValue, setParamValue, handleAddParameter }) {
  return (
    <CxDialogSection title={t('adminDialog.dsParams', { defaultValue: 'Additional Parameters' })}>
      {Object.keys(formData.additionalParameters || {}).length > 0 && (
        <div className="cx-dlg-tokens">
          {Object.entries(formData.additionalParameters || {}).map(([key, value]) => (
            <ParameterTag
              key={key}
              paramKey={key}
              paramValue={value}
              onRemove={handleRemoveParameter}
            />
          ))}
        </div>
      )}
      <div className="cx-dlg-field__row">
        <input
          type="text"
          value={paramKey}
          onChange={(e) => setParamKey(e.target.value)}
          placeholder="Parameter name"
          className="cx-dlg-input"
        />
        <input
          type="text"
          value={paramValue}
          onChange={(e) => setParamValue(e.target.value)}
          placeholder="Value"
          className="cx-dlg-input"
        />
        <button
          type="button"
          onClick={handleAddParameter}
          className="cx-btn"
          disabled={!paramKey.trim()}
        >
          <Plus size={13} />
          {t('adminDialog.add', { defaultValue: 'Add' })}
        </button>
      </div>
    </CxDialogSection>
  );
}
