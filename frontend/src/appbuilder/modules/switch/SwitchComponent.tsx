import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';

/**
 * Toggle drawn as a styled hidden checkbox, keeping the browser's keyboard and focus behaviour without a CSS file. The
 * value is also written to window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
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

export const SwitchComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';

  const mapValue = useCallback((on: boolean) => {
    const format = p.valueFormat || 'boolean';
    if (format === 'number') return on ? 1 : 0;
    if (format === 'text') return on ? (p.trueValue ?? 'true') : (p.falseValue ?? 'false');
    return on;
  }, [p.valueFormat, p.trueValue, p.falseValue]);

  const [on, setOn] = useState<boolean>(p.defaultValue === true || p.defaultValue === 'true');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = p.defaultValue === true || p.defaultValue === 'true';
    setOn(initial);
    publishValue(component.id, stateName, mapValue(initial));
     
  }, [p.defaultValue, stateName, component.id, mapValue]);

  const onToggle = (next: boolean) => {
    setTouched(true);
    setOn(next);
    publishValue(component.id, stateName, mapValue(next));
  };

  const label = resolveI18n(p.label, t);
  const onLabel = resolveI18n(p.onLabel, t) || 'On';
  const offLabel = resolveI18n(p.offLabel, t) || t('widget.off', { defaultValue: 'Off' });
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && !on;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: disabled ? 'default' : 'pointer' }}>
        <input
          type="checkbox"
          checked={on}
          disabled={disabled}
          onChange={(e) => onToggle(e.target.checked)}
          style={{ position: 'absolute', opacity: 0, width: '34px', height: '18px', margin: 0, cursor: disabled ? 'default' : 'pointer' }}
        />
        <span
          aria-hidden="true"
          style={{
            width: '34px',
            height: '18px',
            flexShrink: 0,
            borderRadius: 'var(--apb-radius)',
            backgroundColor: disabled ? 'var(--apb-surface-alt)' : on ? 'var(--cs-accent)' : 'var(--apb-border-field)',
            transition: 'background-color 120ms ease',
            position: 'relative'
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: '2px',
              left: on ? '18px' : '2px',
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              backgroundColor: 'var(--apb-surface, #ffffff)',
              transition: 'left 120ms ease'
            }}
          />
        </span>
        <span style={{ fontSize: '14px', color: 'var(--apb-heading, #16181d)' }}>{on ? onLabel : offLabel}</span>
      </label>
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.mustBeOn', { defaultValue: "Must be switched on" })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
