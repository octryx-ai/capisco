import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';
import { usePageQuery } from '../../hooks/usePageData';

/**
 * Radio group (single selection, all options visible) with options from JSON or a named page query, as in the select
 * widget. The value is also written to window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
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
  { label: 'Example B', value: 'b' }
];

export const RadioGroupComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';
  const horizontal = (p.orientation || 'vertical') === 'horizontal';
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

  const [value, setValue] = useState<string>(() => resolveAll(p.defaultValue || ''));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = resolveAll(p.defaultValue || '');
    setValue(initial);
    publishValue(component.id, stateName, initial);
  }, [p.defaultValue, stateName, component.id]);

  const onSelect = useCallback(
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

  // A shared name value per widget keeps the radios separate from each other
  const groupName = `radio-${component.id}`;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <div
        style={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column', flexWrap: horizontal ? 'wrap' : 'nowrap', gap: horizontal ? '14px' : '5px' }}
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
              type="radio"
              name={groupName}
              value={o.value}
              checked={value === o.value}
              disabled={disabled}
              onChange={() => onSelect(o.value)}
              style={{ accentColor: 'var(--cs-accent)' }}
            />
            {resolveI18n(o.label, t)}
          </label>
        ))}
      </div>
      {query.loading && (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{t('widget.loadingOptions', { defaultValue: 'Loading options...' })}</span>
      )}
      {query.error && <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{query.error}</span>}
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.requiredField', { defaultValue: 'Required field' })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
