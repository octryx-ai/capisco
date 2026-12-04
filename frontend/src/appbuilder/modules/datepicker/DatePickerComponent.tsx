import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';
import { DateTimeInput } from '../../../components/ui/DateTimeInput';
import '../input/field.css';

/**
 * Date/time picker on the native fields (date | datetime-local | time | month, properties.mode); defaultValue also
 * accepts "today" or "now". The value is also written to window.appBuilderActionInputs, where substituteVars reads
 * ${input.<name>}.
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

/** Convert "today"/"now" into the format the respective field type expects. */
const resolveDefault = (raw: string, mode: string): string => {
  const value = resolveAll(raw || '');
  const keyword = value.trim().toLowerCase();
  if (keyword !== 'today' && keyword !== 'now') return value;
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (mode === 'time') return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (mode === 'month') return day.slice(0, 7);
  if (mode === 'datetime') return `${day}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return day;
};

export const DatePickerComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const fieldId = React.useId();
  const p = component.properties || {};
  const mode = (p.mode as string) || 'date';
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';

  const [value, setValue] = useState<string>(() => resolveDefault(p.defaultValue, mode));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = resolveDefault(p.defaultValue, mode);
    setValue(initial);
    publishValue(component.id, stateName, initial);
  }, [p.defaultValue, mode, stateName, component.id]);

  const onChange = useCallback(
    (raw: string) => {
      setTouched(true);
      setValue(raw);
      publishValue(component.id, stateName, raw);
    },
    [component.id, stateName]
  );

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && value === '';
  const describedBy = invalid ? `${fieldId}-error` : help ? `${fieldId}-hint` : undefined;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label htmlFor={fieldId} style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && (
            <span aria-hidden="true" style={{ color: 'var(--cs-danger-ink)' }}>
              {' '}
              *
            </span>
          )}
        </label>
      )}
      <DateTimeInput
        id={fieldId}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        mode={mode}
        value={value}
        min={p.min || undefined}
        max={p.max || undefined}
        required={required}
        disabled={p.disabled === true || p.disabled === 'true'}
        readOnly={p.readOnly === true || p.readOnly === 'true'}
        invalid={invalid}
        onBlur={() => setTouched(true)}
        onChange={e => onChange(e.target.value)}
        className="apb-field"
        style={{ borderColor: invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)', borderRadius: 'var(--apb-radius-sm)' }}
      />
      {invalid ? (
        <span id={`${fieldId}-error`} role="alert" style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>
          {t('widget.requiredField', { defaultValue: 'Required field' })}
        </span>
      ) : help ? (
        <span id={`${fieldId}-hint`} style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
          {help}
        </span>
      ) : null}
    </div>
  );
};
