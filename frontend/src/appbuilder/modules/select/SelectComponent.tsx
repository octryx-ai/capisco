import React, { useState, useEffect, useCallback, useMemo, useRef, useId } from 'react';
import '../input/field.css';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll, getPageParams } from '../../utils/textResolve';
import { setPageParam, PAGE_PARAM_NAME } from '../../utils/pageParams';
import { usePageQuery } from '../../hooks/usePageData';
import { SelectButtons } from './SelectButtons';
import { tenantError, tenantOptions, useTenants } from '../../utils/tenants';
import './select.css';

/**
 * Single selection with options from JSON, from a named page query (optionsQuery + labelField/valueField) or, with
 * optionsSource 'tenants', the tenants the user may see (value = id, text = name). The value is also written to
 * window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
 */
/** Button mode: 'primary' fills the button (the recommended choice), 'danger'/'success' colour it. */
type OptionTone = 'primary' | 'danger' | 'success';
const TONES: OptionTone[] = ['primary', 'danger', 'success'];
const toneOf = (raw: unknown): OptionTone | undefined => ((TONES as unknown[]).includes(raw) ? (raw as OptionTone) : undefined);

interface OptionDef {
  label: string;
  value: string;
  icon?: string;
  tone?: OptionTone;
}

const parseOptions = (raw: any): OptionDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((o: any) =>
      o !== null && typeof o === 'object'
        ? {
            label: String(o.label ?? o.value ?? ''),
            value: String(o.value ?? o.label ?? ''),
            icon: typeof o.icon === 'string' ? o.icon : undefined,
            tone: toneOf(o.tone)
          }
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

export const SelectComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const controlId = useId();
  const buttons = p.displayMode === 'buttons';
  // Button mode look: compact size, the label on the same line (or only for screen readers), one line with a More menu
  const compact = buttons && p.buttonSize === 'compact';
  const labelPosition = p.labelPosition === 'inline' || p.labelPosition === 'hidden' ? p.labelPosition : 'above';
  const overflow = buttons && p.overflow === 'menu' ? 'menu' : 'wrap';
  const maxVisible = Number.isFinite(Number(p.maxVisible)) && Number(p.maxVisible) > 0 ? Math.floor(Number(p.maxVisible)) : undefined;
  const tenantSource = p.optionsSource === 'tenants';
  const tenantsLoaded = useTenants(tenantSource);
  const query = usePageQuery(tenantSource ? undefined : p.optionsQuery);

  const options = useMemo<OptionDef[]>(() => {
    if (tenantSource) return tenantOptions().map(o => ({ label: o.label, value: o.value }));
    if (p.optionsQuery && query.exists) {
      const labelField = (p.labelField as string) || 'label';
      const valueField = (p.valueField as string) || 'value';
      return query.data.map((row: any) => ({
        label: String(row?.[labelField] ?? row?.[valueField] ?? ''),
        value: String(row?.[valueField] ?? row?.[labelField] ?? ''),
        icon: typeof row?.icon === 'string' ? row.icon : undefined,
        tone: toneOf(row?.tone)
      }));
    }
    return parseOptions(p.options);
  }, [tenantSource, tenantsLoaded, p.optionsQuery, p.options, p.labelField, p.valueField, query.exists, query.data]);

  // In the editor, show sample entries when no options are configured
  const shown = options.length > 0 ? options : editMode ? EDIT_SAMPLE : [];

  // Optional: the choice is a page parameter (URL, ${param.x}); the URL wins
  // over the default so a link or reload keeps the selection.
  const pageParam = typeof p.pageParam === 'string' && PAGE_PARAM_NAME.test(p.pageParam.trim()) ? p.pageParam.trim() : '';
  const selectFirst = p.selectFirst === true || p.selectFirst === 'true';
  const initialValue = () => (pageParam && getPageParams()[pageParam]) || resolveAll(p.defaultValue || '');
  const [value, setValue] = useState<string>(initialValue);
  const [touched, setTouched] = useState(false);
  const previousResetKey = useRef(p.resetKey);

  useEffect(() => {
    const reset = !Object.is(previousResetKey.current, p.resetKey);
    previousResetKey.current = p.resetKey;
    // A new confirmed context must replace even a previously selected URL value.
    const initial = reset ? resolveAll(p.defaultValue || '') : initialValue();
    setValue(initial);
    if (reset) setTouched(false);
    publishValue(component.id, stateName, initial);
    if (pageParam && (initial || reset) && !editMode) setPageParam(pageParam, initial);
  }, [p.defaultValue, p.resetKey, stateName, component.id, pageParam]);

  // Nothing chosen yet but options loaded: take the first one when configured.
  useEffect(() => {
    if (!selectFirst || editMode || value !== '' || options.length === 0) return;
    const first = options[0].value;
    setValue(first);
    publishValue(component.id, stateName, first);
    if (pageParam) setPageParam(pageParam, first);
  }, [selectFirst, editMode, value, options, component.id, stateName, pageParam]);

  // Back/forward or another widget changed the parameter: follow it.
  useEffect(() => {
    if (!pageParam) return;
    const follow = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      if (detail.name === pageParam && typeof detail.value === 'string') setValue(detail.value);
    };
    document.addEventListener('page-param-changed', follow);
    return () => document.removeEventListener('page-param-changed', follow);
  }, [pageParam]);

  const onChange = useCallback(
    (raw: string) => {
      setValue(raw);
      publishValue(component.id, stateName, raw);
      if (pageParam && !editMode) setPageParam(pageParam, raw);
    },
    [component.id, stateName, pageParam, editMode]
  );

  // Only the opt-in button mode clears an action removed from its current
  // choices. Never retain a previously permitted action after a context update.
  useEffect(() => {
    if (!buttons || editMode || !value || (p.optionsQuery && (query.loading || query.error))) return;
    if (!options.some(option => option.value === value)) onChange('');
  }, [buttons, editMode, value, p.optionsQuery, query.loading, query.error, options, onChange]);

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && value === '';

  const showLabel = !!label && labelPosition !== 'hidden';
  const control = buttons ? (
    <SelectButtons
      options={shown}
      value={value}
      compact={compact}
      overflow={overflow}
      maxVisible={maxVisible}
      disabled={p.disabled === true || p.disabled === 'true' || Boolean(p.optionsQuery && (query.loading || query.error))}
      labelledBy={showLabel ? `${controlId}-label` : undefined}
      ariaLabel={label || resolveI18n(p.placeholder, t) || undefined}
      onBlur={() => setTouched(true)}
      onChoose={choice => onChange(value === choice && !required ? '' : choice)}
    />
  ) : (
    <select
      className="apb-field"
      id={controlId}
      value={value}
      required={required}
      aria-label={showLabel ? undefined : label || undefined}
      disabled={p.disabled === true || p.disabled === 'true'}
      onBlur={() => setTouched(true)}
      onChange={e => onChange(e.target.value)}
      style={{
        width: labelPosition === 'inline' ? 'auto' : '100%',
        flex: labelPosition === 'inline' ? '1 1 auto' : undefined,
        minWidth: 0,
        padding: '6px 8px',
        fontSize: '14px',
        color: 'var(--apb-heading, #16181d)',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: `1px solid ${invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)'}`,
        borderRadius: 'var(--apb-radius-sm)',
        outline: 'none'
      }}
    >
      <option value="">{resolveI18n(p.placeholder, t) || '--'}</option>
      {shown.map((o, i) => (
        <option key={`${o.value}-${i}`} value={o.value}>
          {resolveI18n(o.label, t)}
        </option>
      ))}
    </select>
  );

  return (
    <div className={`apb-select apb-select--label-${labelPosition}`} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div className="apb-select__line">
        {showLabel && (
          <label id={`${controlId}-label`} htmlFor={buttons ? undefined : controlId} className="apb-select__label">
            {label}
            {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
          </label>
        )}
        {control}
      </div>
      {query.loading && (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{t('widget.loadingOptions', { defaultValue: 'Loading options...' })}</span>
      )}
      {query.error && <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{query.error}</span>}
      {tenantSource && tenantsLoaded && tenantError() && <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{tenantError()}</span>}
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.requiredField', { defaultValue: 'Required field' })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
