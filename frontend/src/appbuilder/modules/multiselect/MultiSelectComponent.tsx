import React, { useState, useEffect, useCallback, useMemo } from 'react';
import '../input/field.css';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';
import { usePageQuery } from '../../hooks/usePageData';

/**
 * Multiple selection as a native <select multiple> or a checkbox list (displayMode), publishing an array of strings.
 * The value is also written to window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
 */
interface OptionDef {
  label: string;
  value: string;
}

const parseOptions = (raw: any): OptionDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((o: any) =>
      o !== null && typeof o === 'object'
        ? { label: String(o.label ?? o.value ?? ''), value: String(o.value ?? o.label ?? '') }
        : { label: String(o), value: String(o) }
    );
  } catch {
    return [];
  }
};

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

const EDIT_SAMPLE: OptionDef[] = [
  { label: 'Example A', value: 'a' },
  { label: 'Example B', value: 'b' },
  { label: 'Example C', value: 'c' }
];

export const MultiSelectComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';
  const asCheckboxes = (p.displayMode || 'list') === 'checkboxes';
  const size = Number(p.size) > 0 ? Number(p.size) : 4;
  const query = usePageQuery(p.optionsQuery);

  const options = useMemo<OptionDef[]>(() => {
    if (p.optionsQuery && query.exists) {
      const labelField = (p.labelField as string) || 'label';
      const valueField = (p.valueField as string) || 'value';
      return query.data.map((row: any) => ({
        label: String(row?.[labelField] ?? row?.[valueField] ?? ''),
        value: String(row?.[valueField] ?? row?.[labelField] ?? '')
      }));
    }
    return parseOptions(p.options);
  }, [p.optionsQuery, p.options, p.labelField, p.valueField, query.exists, query.data]);

  const shown = options.length > 0 ? options : editMode ? EDIT_SAMPLE : [];

  const [values, setValues] = useState<string[]>(() =>
    resolveAll(p.defaultValue || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  );
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = resolveAll(p.defaultValue || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    setValues(initial);
    publishValue(component.id, stateName, initial);
  }, [p.defaultValue, stateName, component.id]);

  const commit = useCallback(
    (next: string[]) => {
      setValues(next);
      publishValue(component.id, stateName, next);
    },
    [component.id, stateName]
  );

  const toggle = (value: string) => {
    commit(values.includes(value) ? values.filter(v => v !== value) : [...values, value]);
  };

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && values.length === 0;
  const borderColor = invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)';

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      {asCheckboxes ? (
        <div
          className="apb-field"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            border: `1px solid ${borderColor}`,
            borderRadius: 'var(--apb-radius-sm)',
            padding: '6px 8px',
            maxHeight: '180px',
            overflowY: 'auto'
          }}
        >
          {shown.length === 0 && (
            <span style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{t('widget.noOptions', { defaultValue: 'No options configured.' })}</span>
          )}
          {shown.map((o, i) => (
            <label
              key={`${o.value}-${i}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '14px',
                color: 'var(--apb-heading, #16181d)',
                cursor: disabled ? 'default' : 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={values.includes(o.value)}
                disabled={disabled}
                onChange={() => {
                  setTouched(true);
                  toggle(o.value);
                }}
              />
              {resolveI18n(o.label, t)}
            </label>
          ))}
        </div>
      ) : (
        <select
          multiple
          size={size}
          value={values}
          disabled={disabled}
          onBlur={() => setTouched(true)}
          onChange={e => commit(Array.from(e.target.selectedOptions).map(o => o.value))}
          className="apb-field"
          style={{
            width: '100%',
            padding: '4px 6px',
            fontSize: '14px',
            color: 'var(--apb-heading, #16181d)',
            backgroundColor: 'var(--apb-surface, #ffffff)',
            border: `1px solid ${borderColor}`,
            borderRadius: 'var(--apb-radius-sm)',
            outline: 'none'
          }}
        >
          {shown.map((o, i) => (
            <option key={`${o.value}-${i}`} value={o.value}>
              {resolveI18n(o.label, t)}
            </option>
          ))}
        </select>
      )}
      {query.loading && (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{t('widget.loadingOptions', { defaultValue: 'Loading options...' })}</span>
      )}
      {query.error && <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{query.error}</span>}
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>
          {t('widget.atLeastOneSelection', { defaultValue: 'At least one selection is required' })}
        </span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
