import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCw, SlidersHorizontal, ZoomOut } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { resolveFilterDefault } from '../utils/filterDefaults';
import { tenantError, tenantOptions, tenantsLoaded, useTenants } from '../utils/tenants';
import { resolveI18n } from '../utils/textResolve';
import { useDarkMode } from '../utils/surface';
import type { HeaderFilter, HeaderState, PageFiltersDef } from './model';
import { defaultLiveOf, defaultTimeOf, isRelative, isSelect, liveOptionsOf, parsePageFilters, queryOptions, staticOptions, zoomedOut } from './model';
import { stateFromSearch } from './url';
import { HEADER_SET, publishHeader, resetHeader } from './state';
import { liveText } from './labels';
import { HeaderField } from './HeaderField';
import { TimeRangePicker } from './TimeRangePicker';
import { PageFilterHint } from './PageFilterHint';
import { moveFilterBarsToHeader, openPageFilterSettings } from './actions';
import { pageBarsOf } from './convert';
import { StickyRegion } from '../components/canvas/sticky/StickyStack';
import './pageFilters.css';
import { dateLocale } from '../../utils/intlLocale';

/** utils/selection FILTERS_RESET, spelled out like the cross-filter host does */
const FILTERS_RESET = 'appbuilder-filters-reset';
/** relative ranges ("last 15 minutes") move with the clock: their bounds are refreshed this often, silently */
const CLOCK_MS = 5000;

const isTenantFilter = (f: HeaderFilter) => f.optionsSource === 'tenants';

/** What the page opens with: the address first, then the configured defaults (nothing invented here). */
export const initialHeaderState = (def: PageFiltersDef, search: string): { state: HeaderState; fromUrl: Set<string> } => {
  const url = stateFromSearch(def, search);
  const values: Record<string, string> = {};
  for (const f of def.filters || []) {
    values[f.name] = url.values[f.name] ?? resolveFilterDefault(f.defaultValue, undefined, '');
  }
  // a tenant the signed-in user cannot see is never offered, also not through a link (the server refuses it anyway)
  if (tenantsLoaded()) {
    const allowed = new Set(tenantOptions().map(o => o.value));
    for (const f of (def.filters || []).filter(isTenantFilter)) if (values[f.name] && !allowed.has(values[f.name])) values[f.name] = '';
  }
  return {
    state: { time: def.time ? (url.time ?? defaultTimeOf(def.time)) : undefined, live: def.live ? (url.live ?? defaultLiveOf(def.live)) : undefined, values },
    fromUrl: new Set(Object.keys(url.values))
  };
};

/**
 * The page's header strip "Time range & filters": filters on the left, time range, live update and refresh on the right.
 * Nothing while the page has no definition (every page made before it existed looks exactly as before) - except in
 * the editor, where a quiet line offers to set one up or to move the page's filter bar into it.
 */
export const PageFilterHeader: React.FC<{ editMode?: boolean }> = ({ editMode = false }) => {
  const raw = useAppBuilderStore(s => (s.settings as any)?.pageFilters);
  const def = useMemo(() => parsePageFilters({ pageFilters: raw }), [raw]);
  const containers = useAppBuilderStore(s => s.containers);
  if (!def) {
    if (!editMode) return null;
    return <PageFilterHint hasBar={pageBarsOf(containers).length > 0} onMove={moveFilterBarsToHeader} onSetUp={openPageFilterSettings} />;
  }
  // a changed definition (editor) starts over from its defaults
  const bar = <HeaderBar key={JSON.stringify(def)} def={def} editMode={editMode} />;
  // fixed at the top while the page scrolls (the viewer; the editor keeps it in the flow)
  return editMode ? (
    bar
  ) : (
    <StickyRegion id="page-filters" edge="top" zIndex={40}>
      <div className="apb-pf-stick">{bar}</div>
    </StickyRegion>
  );
};

const HeaderBar: React.FC<{ def: PageFiltersDef; editMode: boolean }> = ({ def, editMode }) => {
  const { t, i18n } = useTranslation();
  const locale = dateLocale(i18n?.language);
  const [{ state: start, fromUrl }] = useState(() => initialHeaderState(def, typeof window === 'undefined' ? '' : window.location.search));
  const [state, setState] = useState<HeaderState>(start);
  const [draft, setDraft] = useState<HeaderState | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const touched = useRef(new Set<string>(fromUrl));
  const filters = def.filters || [];

  const commit = (next: HeaderState, url = !editMode) => {
    stateRef.current = next;
    setState(next);
    setDraft(null);
    publishHeader(def, next, { url });
  };

  // The values are in place before the page's first queries run (layout effect of a child, the bridge starts them
  // in its effect afterwards) - silently, nothing has run yet. Leaving: they go.
  useLayoutEffect(() => {
    publishHeader(def, stateRef.current, { silent: true });
    const reapply = () => publishHeader(def, stateRef.current, { silent: true });
    document.addEventListener(FILTERS_RESET, reapply);
    return () => {
      document.removeEventListener(FILTERS_RESET, reapply);
      resetHeader();
    };
  }, [def]);

  // a widget zoomed into a range (or asked for another live interval): taken over like the viewer's own pick
  useEffect(() => {
    const take = (e: Event) => {
      const patch = (e as CustomEvent<Partial<HeaderState>>).detail || {};
      commit({ ...stateRef.current, ...patch, values: { ...stateRef.current.values, ...(patch.values || {}) } });
    };
    document.addEventListener(HEADER_SET, take);
    return () => document.removeEventListener(HEADER_SET, take);
  }, [def]);

  // the bounds of a relative range follow the clock (a live rerun of "last 15 minutes" reads fresh bounds)
  useEffect(() => {
    if (!def.time) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden' || !isRelative(stateRef.current.time)) return;
      publishHeader(def, stateRef.current, { silent: true });
    }, CLOCK_MS);
    return () => clearInterval(timer);
  }, [def]);

  // tenants: check what came from the address, and put in a "${tenant.own}" default once the own tenant is known
  const tenantNeeded = filters.some(isTenantFilter);
  const tenantsReady = useTenants(tenantNeeded);
  useEffect(() => {
    if (!tenantNeeded || !tenantsReady) return;
    const allowed = new Set(tenantOptions().map(o => o.value));
    const values = { ...stateRef.current.values };
    let changed = false;
    for (const f of filters.filter(isTenantFilter)) {
      const value = values[f.name] ?? '';
      if (value && !allowed.has(value)) {
        values[f.name] = '';
        changed = true;
        continue;
      }
      if (!value && !touched.current.has(f.name)) {
        const preset = resolveFilterDefault(f.defaultValue, undefined, '');
        if (preset && allowed.has(preset)) {
          values[f.name] = preset;
          changed = true;
        }
      }
    }
    if (changed) commit({ ...stateRef.current, values }, false);
  }, [tenantNeeded, tenantsReady]);

  const queryStates = useAppBuilderStore(s => s.queryStates);
  const optionsOf = (f: HeaderFilter): Array<{ value: string; label: string }> => {
    if (isTenantFilter(f)) return tenantOptions();
    if (f.optionsQuery) return queryOptions(queryStates?.[f.optionsQuery]?.data, f.valueField, f.labelField);
    return staticOptions(f);
  };

  const shown = draft ?? state;
  const change = (patch: Partial<HeaderState>, name?: string) => {
    if (name) touched.current.add(name);
    const next = { ...shown, ...patch, values: { ...shown.values, ...(patch.values || {}) } };
    if (def.applyButton) setDraft(next);
    else commit(next);
  };

  const refreshNow = () => {
    publishHeader(def, stateRef.current, { silent: true });
    const store = useAppBuilderStore.getState();
    for (const q of Object.values(store.pageQueries)) {
      const known = store.queryStates?.[q.name];
      if (!q.derive && known?.lastRun && !known.isLoading && store.canAutomaticallyRunPageQuery(q.name)) void store.runPageQuery(q.name, { force: true });
    }
  };

  const liveLabel = resolveI18n(def.live?.label, t) || t('pageFilters.live.label', { defaultValue: 'Auto refresh' });
  // dark mode: the strip is drawn like the tiles below it (utils/surface DARK), also on a page with a light theme
  const dark = useDarkMode();
  return (
    <div
      className={`apb-pf${editMode ? ' apb-pf--edit' : ''}${dark ? ' apb-pf--dark' : ''}`}
      role="region"
      aria-label={t('pageFilters.region', { defaultValue: 'Time range and filters of this page' })}
    >
      <div className="apb-pf__filters">
        {filters.map(f => (
          <HeaderField
            key={f.name}
            filter={f}
            value={shown.values[f.name] ?? ''}
            options={isSelect(f) ? optionsOf(f) : []}
            onPick={value => change({ values: { [f.name]: value } }, f.name)}
          />
        ))}
        {tenantNeeded && tenantError() && (
          <span className="apb-pf__error" role="status">
            {t('filterbar.tenantsFailed', { defaultValue: 'Tenants could not be loaded' })}
          </span>
        )}
        {def.applyButton && (
          <button type="button" className="apb-pf-apply" disabled={!draft} onClick={() => draft && commit(draft)}>
            {resolveI18n(def.applyLabel, t) || t('filterbar.apply', { defaultValue: 'Apply' })}
          </button>
        )}
      </div>
      <div className="apb-pf__time">
        {def.time && (
          <TimeRangePicker time={def.time} value={shown.time ?? defaultTimeOf(def.time)} locale={locale} onChange={token => change({ time: token })} />
        )}
        {def.time && def.time.custom !== false && (
          <button
            type="button"
            className="apb-pf-icon"
            onClick={() => change({ time: zoomedOut(def.time!, shown.time ?? defaultTimeOf(def.time!)) })}
            aria-label={t('pageFilters.zoomOut', { defaultValue: 'Zoom out (twice the range)' })}
            title={t('pageFilters.zoomOut', { defaultValue: 'Zoom out (twice the range)' })}
          >
            <ZoomOut size={14} aria-hidden="true" />
          </button>
        )}
        {(def.live || !editMode) && (
          <div className={`apb-pf-refresh${shown.live && shown.live !== 'off' ? ' apb-pf-refresh--on' : ''}`} role="group" aria-label={liveLabel}>
            {!editMode && (
              <button
                type="button"
                className="apb-pf-refresh__now"
                onClick={refreshNow}
                aria-label={t('pageFilters.refreshNow', { defaultValue: 'Refresh now' })}
                title={t('pageFilters.refreshNow', { defaultValue: 'Refresh now' })}
              >
                <RotateCw size={14} aria-hidden="true" />
              </button>
            )}
            {def.live && (
              <select
                className="apb-pf-refresh__every"
                aria-label={liveLabel}
                title={liveLabel}
                value={shown.live ?? defaultLiveOf(def.live)}
                onChange={e => change({ live: e.target.value })}
              >
                {liveOptionsOf(def.live).map(o => (
                  <option key={o} value={o}>
                    {liveText(t, o)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {editMode && (
          <button
            type="button"
            className="apb-pf-icon"
            onClick={openPageFilterSettings}
            aria-label={t('pageFilters.edit', { defaultValue: 'Edit time range and filters' })}
            title={t('pageFilters.edit', { defaultValue: 'Edit time range and filters' })}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

export default PageFilterHeader;
