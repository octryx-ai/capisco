import React, { useState, useEffect, useCallback } from 'react';
import '../input/field.css';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';

/**
 * Multi-line text field with an optional character counter.
 *
 * ${input.<name>} is read in utils/textResolve.substituteVars from
 * window.appBuilderActionInputs - which is why it is written there in addition
 * to window.appBuilderInputs.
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

export const TextareaComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const showCounter = p.showCounter === true || p.showCounter === 'true';
  const rows = Number(p.rows) > 0 ? Number(p.rows) : 4;
  const maxLength = Number(p.maxLength) > 0 ? Number(p.maxLength) : undefined;

  const [value, setValue] = useState<string>(() => resolveAll(p.defaultValue || ''));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = resolveAll(p.defaultValue || '');
    setValue(initial);
    publishValue(component.id, stateName, initial);
     
  }, [p.defaultValue, stateName, component.id]);

  const onChange = useCallback((raw: string) => {
    setValue(raw);
    publishValue(component.id, stateName, raw);
  }, [component.id, stateName]);

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && value.trim() === '';

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label htmlFor={`apb-field-${component.id}`} style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <textarea
        id={`apb-field-${component.id}`}
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={resolveI18n(p.placeholder, t) || (editMode ? 'Multi-line sample text' : '')}
        required={required}
        disabled={p.disabled === true || p.disabled === 'true'}
        readOnly={p.readOnly === true || p.readOnly === 'true'}
        onBlur={() => setTouched(true)}
        onChange={(e) => onChange(e.target.value)}
        className="apb-field"
        style={{
          width: '100%',
          padding: '6px 8px',
          fontSize: '14px',
          color: 'var(--apb-heading, #16181d)',
          border: `1px solid ${invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)'}`,
          borderRadius: 'var(--apb-radius-sm)',
          resize: 'vertical',
          fontFamily: 'inherit',
          outline: 'none'
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '11px', color: invalid ? 'var(--cs-danger-ink)' : 'var(--apb-muted)' }}>
          {invalid ? t('widget.requiredField', { defaultValue: 'Required field' }) : help}
        </span>
        {showCounter && (
          <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', whiteSpace: 'nowrap' }}>
            {maxLength ? `${value.length} / ${maxLength}` : `${value.length}`}
          </span>
        )}
      </div>
    </div>
  );
};
