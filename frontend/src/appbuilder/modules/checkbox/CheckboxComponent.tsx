import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';

/**
 * A single checkbox publishing a boolean, or with valueFormat 'number' 1/0 and with 'text' the configured
 * trueValue/falseValue (e.g. 'Y'/'N'). The value is also written to window.appBuilderActionInputs, where substituteVars
 * reads ${input.<name>}.
 */
const publishValue = (componentId: string, stateName: string | undefined, value: any) => {
  const w = window as any;
  w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [componentId]: value };
  w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [componentId]: value };
  if (stateName) {
    w.appBuilderInputs[stateName] = value;
    w.appBuilderActionInputs[stateName] = value;
  }
  document.dispatchEvent(
    new CustomEvent('appbuilder-input-changed', {
      detail: { componentId, name: stateName || componentId, value }
    })
  );
};

export const CheckboxComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';

  const mapValue = useCallback(
    (checked: boolean) => {
      const format = p.valueFormat || 'boolean';
      if (format === 'number') return checked ? 1 : 0;
      if (format === 'text') return checked ? (p.trueValue ?? 'true') : (p.falseValue ?? 'false');
      return checked;
    },
    [p.valueFormat, p.trueValue, p.falseValue]
  );

  const [checked, setChecked] = useState<boolean>(p.defaultValue === true || p.defaultValue === 'true');
  const [touched, setTouched] = useState(false);
  const previousResetKey = useRef(p.resetKey);

  useEffect(() => {
    if (!Object.is(previousResetKey.current, p.resetKey)) setTouched(false);
    previousResetKey.current = p.resetKey;
    const initial = p.defaultValue === true || p.defaultValue === 'true';
    setChecked(initial);
    publishValue(component.id, stateName, mapValue(initial));
  }, [p.defaultValue, p.resetKey, stateName, component.id, mapValue]);

  const onToggle = (next: boolean) => {
    setTouched(true);
    setChecked(next);
    publishValue(component.id, stateName, mapValue(next));
  };

  const label = resolveI18n(p.label, t) || (editMode ? 'Checkbox' : '');
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && !checked;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px',
          fontSize: '14px',
          color: 'var(--apb-heading, #16181d)',
          cursor: disabled ? 'default' : 'pointer'
        }}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={e => onToggle(e.target.checked)}
          style={{ marginTop: '2px', width: '15px', height: '15px', accentColor: 'var(--cs-accent)' }}
        />
        <span>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </span>
      </label>
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)', marginLeft: '23px' }}>
          {t('widget.confirmationRequired', { defaultValue: 'Confirmation required' })}
        </span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginLeft: '23px' }}>{help}</span>
      ) : null}
    </div>
  );
};
