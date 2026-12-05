import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { tenantError, tenantOptions, useTenants } from '../../utils/tenants';
import { resolveFilterDefault } from '../../utils/filterDefaults';
import { FILTERS_RESET } from '../../utils/selection';
import { cssColor, surfaceStyle, textColor, useDarkMode } from '../../utils/surface';
import { TableFilterHost } from './TableFilterHost';
import { onlyCrossFilters, withoutCrossFilters } from '../../crossfilter/model';
import { headerValues, withoutHeader } from '../../pagefilters/state';
import { queryOptions } from '../../pagefilters/model';
import { useAppBuilderStore } from '../../store';

/** An option of a select filter: the value goes into the query, the text on screen. */
interface FilterOption {
  value: string;
  label: string;
}

interface FilterDef {
  name: string; // key -> ${filter.name}
  label: string;
  type?: string; // text | number | date | select
  placeholder?: string; // shown in an empty field (displayMode "search")
  options?: Array<string | FilterOption>; // for select
  /**
   * Where the options come from when they are not in the layout.
   * 'tenants' = the tenants the logged-in user is allowed to see.
   */
  optionsSource?: string;
  /** Options from a named page query: valueField / labelField, by default the first and second column. */
  optionsQuery?: string;
  valueField?: string;
  labelField?: string;
  /**
   * Default: the value that sits in the field without anyone doing anything. Either literal or symbolic
   * ("${tenant.own}" = the user's own tenant), see utils/filterDefaults.
   */
  defaultValue?: string;
  /** Optional URL parameter to prefill this filter before its configured default. */
  urlParam?: string;
  allowAll?: boolean;
  required?: boolean;
}

const parseFilters = (raw: any): FilterDef[] => {
  if (!raw) return [];
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
};

/** Options from the layout: a list of texts and a {value,label} list are both allowed. */
const parseOptions = (options?: Array<string | FilterOption>): FilterOption[] =>
  (options || []).map(o => (typeof o === 'string' ? { value: o, label: o } : { value: String(o?.value ?? ''), label: String(o?.label ?? o?.value ?? '') }));

/**
 * Global filter bar (the Grafana pattern): sets window.appBuilderPageFilters
 * and fires 'appbuilder-filters-changed'. Other widgets use ${filter.x} in
 * their queries and reload on that event.
 */
export const FilterBarComponent: React.FC<ComponentRenderProps> = props =>
  props.component.properties?.displayMode === 'table' ? <TableFilterHost {...props} /> : <GlobalFilterBarComponent {...props} />;

/** Legacy global modes retain their original defaults, events and query contract. */
const GlobalFilterBarComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const filters = parseFilters(component.properties?.filters);
  const [values, setValues] = useState<Record<string, string>>({});

  /**
   * The signed-in user's tenants, once a filter asks for them, from the shared register (utils/tenants). Sharing it
   * keeps the bar's names consistent with table columns and tile titles.
   */
  const needsTenantList = filters.some(f => f.optionsSource === 'tenants');
  const tenantsLoaded = useTenants(needsTenantList);

  const queryStates = useAppBuilderStore(s => s.queryStates);
  const optionsFor = useCallback(
    (f: FilterDef): FilterOption[] => {
      if (f.optionsSource === 'tenants') return tenantOptions();
      if (f.optionsQuery) return queryOptions(queryStates?.[f.optionsQuery]?.data, f.valueField, f.labelField);
      return parseOptions(f.options);
    },
    [tenantsLoaded, queryStates]
  );

  const requiredNames = filters.filter(f => f.type === 'select' && (f.required || f.allowAll === false)).map(f => f.name);
  const requiredSignature = JSON.stringify(requiredNames);
  const isComplete = (next: Record<string, string>) => requiredNames.every(name => !!next[name]);
  const commit = useCallback(
    (next: Record<string, string>) => {
      if (JSON.parse(requiredSignature).some((name: string) => !next[name])) return;
      // the page's cross-filters (cf.*) and the page header's values (pagefilters) are not this bar's values - they stay
      const all = { ...onlyCrossFilters((window as any).appBuilderPageFilters || {}), ...headerValues(), ...next };
      (window as any).appBuilderPageFilters = all;
      document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: { ...all } }));
    },
    [requiredSignature]
  );

  /**
   * The default as it stands in the page's configuration - resolved with what is only known at runtime (the
   * user's own tenant). Depends on the register: the own tenant comes from a fetch that is still running on
   * first paint.
   */
  const defaultsSignature = JSON.stringify(filters.map(f => [f.name, f.defaultValue, f.urlParam]));
  const locationParams = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const prefillParams = new URLSearchParams();
  filters.forEach(f => {
    const key = f.urlParam?.trim();
    if (key && locationParams.has(key)) prefillParams.set(key, locationParams.get(key) ?? '');
  });
  // Unrelated URL changes must not reset user edits or affect legacy filters.
  const urlSearch = prefillParams.toString();
  const preset = useMemo(() => {
    const values: Record<string, string> = {};
    filters.forEach(f => {
      const value = resolveFilterDefault(f.defaultValue, f.urlParam, urlSearch);
      if (value !== '') values[f.name] = value;
    });
    return values;
  }, [defaultsSignature, tenantsLoaded, urlSearch]);

  /**
   * Apply the defaults - when the page opens and after every clean-up. The ordering is the crux: the viewer
   * clears all filter values both when entering AND when leaving a page (utils/selection).
   */
  useEffect(() => {
    const apply = () => {
      setValues(preset);
      // Only report when something really changes. An event on every mount
      // would make every tile load a second time although it already read the
      // values from window on its first load.
      const previous = (window as any).appBuilderPageFilters || {};
      const hasChanged = JSON.stringify(withoutCrossFilters(withoutHeader(previous))) !== JSON.stringify(preset);
      (window as any).appBuilderPageFilters = { ...onlyCrossFilters(previous), ...headerValues(), ...preset };
      if (hasChanged && !editMode) commit(preset);
    };
    apply();
    document.addEventListener(FILTERS_RESET, apply);
    return () => document.removeEventListener(FILTERS_RESET, apply);
  }, [preset, editMode, commit]);

  const apply = useCallback(() => commit(values), [values, commit]);

  const setValue = (name: string, value: string) => {
    setValues(prev => ({ ...prev, [name]: value }));
  };

  /**
   * Select fields take effect immediately. In a text field the intermediate
   * state while typing is useless, whereas a select has no intermediate state
   * - an extra click on "apply" would only be an obstacle there.
   */
  const setAndApply = (name: string, value: string) => {
    const next = { ...values, [name]: value };
    setValues(next);
    if (!editMode) commit(next);
  };

  const placeholder = useMemo(() => t('filterbar.any', { defaultValue: 'All' }), [t]);

  /** Colours of the bar follow the theme, light or dark. */
  const dark = useDarkMode();
  /**
   * The button carries the accent colour - and has to bring its own text
   * colour with it. White on the light blue dark-mode accent (#93c5fd) comes
   * to a contrast of 1.8 and was unreadable; surfaceStyle picks the text
   * colour from the lightness of the surface, in light mode as in dark.
   */
  const button = useMemo(() => surfaceStyle(cssColor('--apb-primary', '#2f5ba8'), dark), [dark]);
  const isPills = component.properties?.displayMode === 'pills';
  const isSingleCompact = !isPills && filters.length === 1;
  const fieldStyle: React.CSSProperties = {
    height: '28px',
    padding: '0 8px',
    backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
    color: 'var(--apb-heading, #16181d)',
    border: '1px solid var(--apb-border, #e8e9ec)',
    borderRadius: 'var(--apb-radius-sm)',
    fontSize: '12px',
    minWidth: isSingleCompact ? '76px' : '96px',
    ...(isSingleCompact ? { flex: '1 1 76px', width: '100%', maxWidth: '240px' } : { maxWidth: '168px' }),
    boxSizing: 'border-box'
  };
  const hasActiveValues = Object.values(values).some(v => typeof v === 'string' && v.trim() !== '');
  // Selects apply on change, so a bar of selects only needs no Apply/Reset; actionButtons 'always' keeps them.
  const immediate = filters.length > 0 && filters.every(f => f.type === 'select');
  const keepButtons = component.properties?.actionButtons === 'always';
  const showApply = !immediate || (keepButtons && !isPills);
  const showReset = hasActiveValues && !editMode && (!immediate || keepButtons);
  const handleResetFilters = () => {
    const empty: Record<string, string> = {};
    setValues(empty);
    if (!editMode) {
      commit(empty);
    }
  };

  // displayMode "search": one search field, applied while typing (short
  // debounce), no frame and no apply button - the list search of a page.
  const searchFilter = component.properties?.displayMode === 'search' ? filters.find(f => !f.type || f.type === 'text') : undefined;
  const searchTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    []
  );
  if (searchFilter) {
    const label = resolveI18n(searchFilter.label, t) || searchFilter.name;
    return (
      <div style={{ width: '100%', display: 'flex', justifyContent: component.properties?.align === 'left' ? 'flex-start' : 'flex-end' }}>
        <input
          type="search"
          aria-label={label}
          placeholder={resolveI18n(searchFilter.placeholder, t) || label}
          value={values[searchFilter.name] || ''}
          disabled={editMode}
          onChange={e => {
            const next = { ...values, [searchFilter.name]: e.target.value };
            setValues(next);
            if (searchTimer.current) clearTimeout(searchTimer.current);
            searchTimer.current = setTimeout(() => commit(next), 200);
          }}
          style={{
            width: '100%',
            maxWidth: '300px',
            height: '30px',
            padding: '0 10px',
            fontSize: '12px',
            color: 'var(--apb-heading, #16181d)',
            backgroundColor: 'var(--apb-surface, #ffffff)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            boxSizing: 'border-box'
          }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: '38px',
        display: 'flex',
        flexWrap: isSingleCompact ? 'nowrap' : 'wrap',
        alignItems: 'center',
        gap: isPills ? '6px 14px' : '6px 10px',
        color: 'var(--apb-text, #4a5058)',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        padding: '4px 10px',
        boxSizing: 'border-box'
      }}
    >
      {filters.map(f => (
        <div
          key={f.name}
          style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '6px', ...(isSingleCompact ? { flex: '1 1 0', minWidth: 0 } : {}) }}
        >
          <label
            style={{
              fontSize: '11px',
              fontWeight: 600,
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
              color: 'var(--apb-muted, #656c7a)',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            {resolveI18n(f.label, t) || f.name}
          </label>
          {f.type === 'select' && isPills ? (
            <div role="group" aria-label={resolveI18n(f.label, t)} style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {optionsFor(f).map(o => (
                <button
                  type="button"
                  key={o.value}
                  aria-pressed={values[f.name] === o.value}
                  disabled={editMode}
                  onClick={() => setAndApply(f.name, o.value)}
                  style={{
                    ...fieldStyle,
                    height: '26px',
                    padding: '0 9px',
                    minWidth: 0,
                    borderRadius: 'var(--apb-radius-sm)',
                    cursor: editMode ? 'default' : 'pointer',
                    fontWeight: values[f.name] === o.value ? 600 : 400,
                    ...(values[f.name] === o.value ? button : {})
                  }}
                >
                  {resolveI18n(o.label, t)}
                </button>
              ))}
            </div>
          ) : f.type === 'select' ? (
            <select
              aria-label={resolveI18n(f.label, t) || f.name}
              required={f.required || f.allowAll === false}
              value={values[f.name] || ''}
              onChange={e => setAndApply(f.name, e.target.value)}
              style={fieldStyle}
            >
              <option value="" disabled={f.required || f.allowAll === false}>
                {f.required || f.allowAll === false ? t('props.contentViewTable.select', { defaultValue: 'Select' }) : placeholder}
              </option>
              {f.urlParam && values[f.name] && !optionsFor(f).some(o => o.value === values[f.name]) && (
                <option value={values[f.name]} disabled>
                  {values[f.name]}
                </option>
              )}
              {optionsFor(f)
                .filter(o => o.value !== '' || (!f.required && f.allowAll !== false))
                .map(o => (
                  <option key={o.value} value={o.value}>
                    {resolveI18n(o.label, t)}
                  </option>
                ))}
            </select>
          ) : (
            <input
              type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
              value={values[f.name] || ''}
              onChange={e => setValue(f.name, e.target.value)}
              style={fieldStyle}
            />
          )}
        </div>
      ))}
      {needsTenantList && tenantError() && (
        <span style={{ fontSize: '11px', color: textColor('#c02f2f', dark) }}>
          {t('filterbar.tenantsFailed', { defaultValue: 'Tenants could not be loaded' })}: {tenantError()}
        </span>
      )}
      {showApply && (
        <button
          type="button"
          onClick={apply}
          disabled={editMode || !isComplete(values)}
          style={{
            height: '28px',
            padding: '0 12px',
            flexShrink: 0,
            whiteSpace: 'nowrap',
            backgroundColor: button.backgroundColor,
            color: button.color,
            border: 'none',
            borderRadius: 'var(--apb-radius-sm)',
            fontSize: '12px',
            fontWeight: 500,
            cursor: editMode ? 'default' : 'pointer'
          }}
        >
          {resolveI18n(component.properties?.applyLabel, t) || t('filterbar.apply', { defaultValue: 'Apply' })}
        </button>
      )}
      {showReset && (
        <button
          type="button"
          onClick={handleResetFilters}
          style={{
            height: '28px',
            padding: '0 9px',
            flexShrink: 0,
            whiteSpace: 'nowrap',
            backgroundColor: 'transparent',
            color: 'var(--apb-muted, #656c7a)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            fontSize: '12px',
            cursor: 'pointer'
          }}
        >
          {t('common.reset', { defaultValue: 'Reset' })}
        </button>
      )}
    </div>
  );
};
