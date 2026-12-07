import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { CxField, CxFieldGrid } from '../ui/CxDialog';
import { CxCard, CxEmpty, CxIconButton } from '../ui/CxTable';

const RULE_TYPES = ['required', 'format', 'range', 'length', 'pattern', 'custom'];

const ValidationEditor = ({ node, onChange, availableVariables = [] }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const id = React.useId();
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const rules = Array.isArray(cfg.validationRules) ? cfg.validationRules : [];
  const setCfg = patch => onChange({ configuration: { ...cfg, ...patch } });

  const addRule = () => setCfg({ validationRules: [...rules, { field: '', ruleType: 'required', value: '', message: '' }] });
  const removeRule = idx => setCfg({ validationRules: rules.filter((_, i) => i !== idx) });
  const setRule = (idx, field, value) => setCfg({ validationRules: rules.map((r, i) => (i === idx ? { ...r, [field]: value } : r)) });
  const label = (key, fallback) => translate(`componentProps.workflow.validation.${key}`, fallback, 'translation');

  const variableNames = [
    ...new Set(
      (Array.isArray(availableVariables) ? availableVariables : []).map(variable => (typeof variable === 'string' ? variable : variable?.name)).filter(Boolean)
    )
  ];

  return (
    <div className="h-full space-y-3 overflow-auto p-4">
      <datalist id={`${id}-variables`}>
        {variableNames.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <CxCard title={label('editor', 'Validation Editor')}>
        <CxField
          label={label('source', 'Data to validate')}
          htmlFor={`${id}-source`}
          help={label('sourceHint', 'Optional ${…} binding to an object or row list. Empty keeps the existing automatic scope.')}
        >
          <input
            id={`${id}-source`}
            className="cx-dlg-input"
            value={cfg.source ?? ''}
            placeholder="${input}"
            onChange={e => {
              const next = { ...cfg };
              if (e.target.value === '') delete next.source;
              else next.source = e.target.value;
              onChange({ configuration: next });
            }}
          />
        </CxField>
        <div className="mt-3 flex flex-wrap gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cfg.failOnInvalid === true} onChange={e => setCfg({ failOnInvalid: e.target.checked })} />
            {label('failOnInvalid', 'Stop when input is invalid')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cfg.outputValid !== false} onChange={e => setCfg({ outputValid: e.target.checked })} />
            {label('outputValid', 'Output Valid')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cfg.outputInvalid !== false} onChange={e => setCfg({ outputInvalid: e.target.checked })} />
            {label('outputInvalid', 'Output Invalid')}
          </label>
        </div>
      </CxCard>
      <CxCard
        title={label('rules', 'Validation Rules')}
        actions={
          <button type="button" onClick={addRule} className="cx-btn cx-btn--primary">
            <Plus size={13} aria-hidden="true" /> {label('add', 'Add')}
          </button>
        }
      >
        <div className="space-y-3">
          {!rules.length && <CxEmpty>{label('noRules', 'No rules')}</CxEmpty>}
          {rules.map((r, idx) => {
            const ruleId = `${id}-rule-${idx}`;
            return (
              <div key={idx} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <CxFieldGrid>
                    <CxField label={`${label('field', 'Field')} ${idx + 1}`} htmlFor={`${ruleId}-field`}>
                      <input
                        id={`${ruleId}-field`}
                        className="cx-dlg-input"
                        value={r.field || ''}
                        list={`${id}-variables`}
                        onChange={e => setRule(idx, 'field', e.target.value)}
                      />
                    </CxField>
                    <CxField label={label('ruleType', 'Type')} htmlFor={`${ruleId}-type`}>
                      <select
                        id={`${ruleId}-type`}
                        className="cx-dlg-input"
                        value={r.ruleType || 'required'}
                        onChange={e => setRule(idx, 'ruleType', e.target.value)}
                      >
                        {RULE_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
                      </select>
                    </CxField>
                    <CxField label={label('value', 'Value')} htmlFor={`${ruleId}-value`}>
                      <input
                        id={`${ruleId}-value`}
                        className="cx-dlg-input"
                        value={r.value || ''}
                        onChange={e => setRule(idx, 'value', e.target.value)}
                      />
                    </CxField>
                    <CxField label={label('message', 'Message')} htmlFor={`${ruleId}-message`}>
                      <input
                        id={`${ruleId}-message`}
                        className="cx-dlg-input"
                        value={r.message || ''}
                        onChange={e => setRule(idx, 'message', e.target.value)}
                      />
                    </CxField>
                  </CxFieldGrid>
                </div>
                <CxIconButton label={label('remove', 'Remove')} icon={<Trash2 size={13} />} onClick={() => removeRule(idx)} />
              </div>
            );
          })}
        </div>
      </CxCard>
    </div>
  );
};

export default ValidationEditor;
