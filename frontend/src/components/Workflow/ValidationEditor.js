import React from 'react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { Field, Input } from '../ui/Field';

const ValidationEditor = ({ node, onChange, availableVariables = [] }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const variablesId = React.useId();
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const rules = Array.isArray(cfg.validationRules) ? cfg.validationRules : [];
  const setCfg = patch => onChange({ configuration: { ...cfg, ...patch } });

  const addRule = () => setCfg({ validationRules: [...rules, { field: '', ruleType: 'required', value: '', message: '' }] });
  const removeRule = idx => setCfg({ validationRules: rules.filter((_, i) => i !== idx) });
  const setRule = (idx, field, value) => setCfg({ validationRules: rules.map((r, i) => (i === idx ? { ...r, [field]: value } : r)) });

  const variableNames = [
    ...new Set(
      (Array.isArray(availableVariables) ? availableVariables : []).map(variable => (typeof variable === 'string' ? variable : variable?.name)).filter(Boolean)
    )
  ];
  const fieldInput = (idx, value, onChangeField) => (
    <Input
      type="text"
      value={value || ''}
      onChange={onChangeField}
      className="input-sm w-full"
      list={variablesId}
      aria-label={`${translate('componentProps.workflow.validation.field', 'Field', 'translation')} ${idx + 1}`}
    />
  );

  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Validation Editor</h3>
      <datalist id={variablesId}>
        {variableNames.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="space-y-4 max-w-3xl">
        <Field
          label={translate('componentProps.workflow.validation.source', 'Data to validate', 'translation')}
          hint={translate(
            'componentProps.workflow.validation.sourceHint',
            'Optional ${…} binding to an object or row list. Empty keeps the existing automatic scope.',
            'translation'
          )}
        >
          <Input
            className="w-full"
            value={cfg.source ?? ''}
            placeholder="${input}"
            onChange={e => {
              const next = { ...cfg };
              if (e.target.value === '') delete next.source;
              else next.source = e.target.value;
              onChange({ configuration: next });
            }}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={cfg.failOnInvalid === true} onChange={e => setCfg({ failOnInvalid: e.target.checked })} />
          {translate('componentProps.workflow.validation.failOnInvalid', 'Stop when input is invalid', 'translation')}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cfg.outputValid !== false} onChange={e => setCfg({ outputValid: e.target.checked })} /> Output Valid
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cfg.outputInvalid !== false} onChange={e => setCfg({ outputInvalid: e.target.checked })} /> Output Invalid
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="font-medium">Validation Rules</div>
            <button onClick={addRule} className="btn-secondary btn-sm">
              Add
            </button>
          </div>
          <div className="space-y-2">
            {rules.length === 0 && <div className="text-sm text-gray-500 dark:text-gray-400">No rules</div>}
            {rules.map((r, idx) => (
              <div key={idx} className="grid grid-cols-4 gap-2 items-center">
                {fieldInput(idx, r.field, e => setRule(idx, 'field', e.target.value))}
                <select value={r.ruleType || 'required'} onChange={e => setRule(idx, 'ruleType', e.target.value)} className="input input-sm">
                  <option value="required">required</option>
                  <option value="format">format</option>
                  <option value="range">range</option>
                  <option value="length">length</option>
                  <option value="pattern">pattern</option>
                  <option value="custom">custom</option>
                </select>
                <input type="text" value={r.value || ''} onChange={e => setRule(idx, 'value', e.target.value)} placeholder="value" className="input input-sm" />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={r.message || ''}
                    onChange={e => setRule(idx, 'message', e.target.value)}
                    placeholder="message"
                    className="input input-sm"
                  />
                  <button onClick={() => removeRule(idx)} className="btn-link-danger">
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ValidationEditor;
