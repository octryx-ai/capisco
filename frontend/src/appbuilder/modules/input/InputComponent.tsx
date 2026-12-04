import React, { useState, useEffect, useCallback, useRef } from 'react';
import './field.css';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';

/**
 * Text field widget (text | email | number | password) whose value is published for other widgets and queries. It is
 * also written to window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
 */
const publishValue = (componentId: string, stateName: string | undefined, value: any) => {
  const w = window as any;
  w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [componentId]: value };
  w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [componentId]: value };
  if (stateName) {
    w.appBuilderInputs[stateName] = value;
    w.appBuilderActionInputs[stateName] = value;
  }
  document.dispatchEvent(new CustomEvent('appbuilder-input-changed', {
    detail: { componentId, name: stateName || componentId, value }
  }));
};

const wrapperStyle: React.CSSProperties = {
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px'
};

const labelStyle: React.CSSProperties = {
  fontSize: '12px',
  fontWeight: 500,
  color: 'var(--apb-text, #4a5058)'
};

const affixStyle: React.CSSProperties = {
  padding: '6px 8px',
  fontSize: '14px',
  color: 'var(--apb-muted, #656c7a)',
  backgroundColor: 'var(--apb-surface-alt, #f3f4f6)',
  border: '1px solid var(--apb-border, #e8e9ec)',
  whiteSpace: 'nowrap'
};

export const InputComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const inputType = (p.inputType as string) || 'text';
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const prefix = resolveI18n(p.prefix, t);
  const suffix = resolveI18n(p.suffix, t);

  const [value, setValue] = useState<string>(() => resolveAll(p.defaultValue || ''));
  const [touched, setTouched] = useState(false);
  const previousResetKey = useRef(p.resetKey);

  // The default value may contain placeholders; re-resolve it when it changes
  useEffect(() => {
    if (!Object.is(previousResetKey.current, p.resetKey)) setTouched(false);
    previousResetKey.current = p.resetKey;
    const initial = resolveAll(p.defaultValue || '');
    setValue(initial);
    publishValue(component.id, stateName, inputType === 'number' && initial !== '' ? Number(initial) : initial);
     
  }, [p.defaultValue, p.resetKey, stateName, component.id, inputType]);

  const onChange = useCallback((raw: string) => {
    setValue(raw);
    publishValue(component.id, stateName, inputType === 'number' && raw !== '' ? Number(raw) : raw);
  }, [component.id, stateName, inputType]);

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && value === '';

  // For number, min/max are value bounds; for text fields they are length
  // bounds - and the HTML attributes for those differ.
  const hasMin = p.min !== undefined && p.min !== '';
  const hasMax = p.max !== undefined && p.max !== '';
  const isNumber = inputType === 'number';

  const control = (
    <input
        id={`apb-field-${component.id}`}
      type={inputType}
      value={value}
      placeholder={resolveI18n(p.placeholder, t) || (editMode ? 'Sample input' : '')}
      min={isNumber && hasMin ? p.min : undefined}
      max={isNumber && hasMax ? p.max : undefined}
      minLength={!isNumber && hasMin ? Number(p.min) : undefined}
      maxLength={!isNumber && hasMax ? Number(p.max) : undefined}
      step={isNumber && p.step !== undefined && p.step !== '' ? p.step : undefined}
      pattern={p.pattern || undefined}
      required={required}
      disabled={p.disabled === true || p.disabled === 'true'}
      readOnly={p.readOnly === true || p.readOnly === 'true'}
      onBlur={() => setTouched(true)}
      onChange={(e) => onChange(e.target.value)}
      className="apb-field"
      style={{
        flex: 1,
        minWidth: 0,
        padding: '6px 8px',
        fontSize: '14px',
        color: 'var(--apb-heading, #16181d)',
        border: `1px solid ${invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)'}`,
        borderRadius: prefix || suffix ? 0 : '4px',
        outline: 'none'
      }}
    />
  );

  return (
    <div style={wrapperStyle}>
      {label && (
        <label htmlFor={`apb-field-${component.id}`} style={labelStyle}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <div style={{ display: 'flex', width: '100%' }}>
        {prefix && <span style={{ ...affixStyle, borderRight: 'none', borderRadius: 'var(--apb-radius-sm) 0 0 var(--apb-radius-sm)' }}>{prefix}</span>}
        {control}
        {suffix && <span style={{ ...affixStyle, borderLeft: 'none', borderRadius: '0 var(--apb-radius-sm) var(--apb-radius-sm) 0' }}>{suffix}</span>}
      </div>
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.requiredField', { defaultValue: 'Required field' })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
