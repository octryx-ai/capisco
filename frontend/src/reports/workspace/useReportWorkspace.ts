import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import type { Container } from '../../appbuilder/types';
import { useAppBuilderStore } from '../../appbuilder/store';
import { fetchPageLayout, PageChangedError } from '../../appbuilder/services/designService';
import { getAuthHeaders, getBackendUrl } from '../../appbuilder/utils/backend';
import { normalizeReport } from '../model/defaults';
import { withReportSettings } from '../model/layoutDoc';
import type { BrandProfile, ReportSettings, ResolvedParameters } from '../model/types';
import { emptyBody } from '../blocks/bodyOps';
import { listReports, myPermissions, resolveParameters } from '../api/reportsApi';
import { effectiveBrand, getBrand } from '../api/brandApi';
import { applyReportValues, clearReportValues } from '../print/runtime';
import { parameterFor, type ParamRequest } from '../params/reportParams';
import type { Selection } from '../print/ReportDocument';

/**
 * The Report Builder's state on top of the App Builder store: the page's containers, page queries and settings are
 * the store's (same save, publish, revisions, history), the report's print settings live in settings.report.
 */

const parseDoc = (json: string | undefined) => {
  try {
    const doc = JSON.parse(json || '{}');
    return doc && typeof doc === 'object' ? doc : {};
  } catch {
    return {};
  }
};

export interface WorkspaceState {
  loading: boolean;
  error: string | null;
  pageName: string;
  versionLabel: string;
  /** The published version ("3.0"), '' when never published. */
  publishedLabel: string;
  canEdit: boolean;
  dirty: boolean;
  report: ReportSettings;
  containers: Container[];
  setReport: (next: ReportSettings) => void;
  setContainers: (next: Container[]) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
  save: (comment?: string) => Promise<boolean>;
  publish: () => Promise<boolean>;
  params: ParamRequest;
  resolved: ResolvedParameters | null;
  paramsError: string | null;
  applyParams: (params: ParamRequest) => Promise<boolean>;
  brand: BrandProfile | null;
  generatedAt: string;
  undo: () => void;
  redo: () => void;
}

export const useReportWorkspace = (pageId: string): WorkspaceState => {
  const store = useAppBuilderStore;
  const containers = useAppBuilderStore(s => s.containers);
  const settings = useAppBuilderStore(s => s.settings) as Record<string, any>;
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageName, setPageName] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [publishedLabel, setPublishedLabel] = useState('');
  const [canEdit, setCanEdit] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [params, setParams] = useState<ParamRequest>({});
  const [resolved, setResolved] = useState<ResolvedParameters | null>(null);
  const [paramsError, setParamsError] = useState<string | null>(null);
  const [brand, setBrand] = useState<BrandProfile | null>(null);
  const [generatedAt] = useState(() => new Date().toISOString());
  const loaded = useRef(false);

  const report = useMemo(() => normalizeReport(settings?.report, pageName), [settings?.report, pageName]);

  // ---- load: the draft, as the App Builder editor does
  useEffect(() => {
    let cancelled = false;
    loaded.current = false;
    const w = window as any;
    w.appBuilderPageId = Number(pageId);
    // the builder previews drafts: free SQL for whoever may edit the page (utils/registeredQuery)
    w.appBuilderRegistered = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const payload = await fetchPageLayout(getBackendUrl(), getAuthHeaders() as any, pageId);
        if (cancelled) return;
        const doc = parseDoc(payload?.layoutJson);
        const name = String(payload?.name || doc?.settings?.report?.title || '');
        const state = store.getState();
        const docSettings = doc.settings && typeof doc.settings === 'object' && !Array.isArray(doc.settings) ? doc.settings : {};
        const isNew = docSettings.pageType !== 'report';
        const next = isNew ? withReportSettings(docSettings, normalizeReport(docSettings.report, name)) : docSettings;
        const body: Container[] = Array.isArray(doc.containers) && doc.containers.length > 0 ? doc.containers : emptyBody();
        state.setLayoutDocument(doc);
        state.setContainers(body, { pushToHistory: false, syncSelection: true });
        state.setSettings(next);
        state.setPageQueries((Array.isArray(doc.queries) ? doc.queries : []) as any);
        state.clearSelection();
        state.clearHistory();
        state.setMode('edit');
        setPageName(name);
        const v = Number(payload?.version);
        setVersionLabel(Number.isFinite(v) && v > 0 ? (v >= 1000 ? `${Math.floor(v / 1000)}.${v % 1000}` : `0.${v}`) : '0.0');
        setDirty(isNew);
        loaded.current = true;
        void state.runQueriesOnLoad();
        listReports()
          .then(list => {
            const entry = (list || []).find(r => String(r.id) === String(pageId));
            if (!cancelled) setPublishedLabel(entry?.activeVersion ? String(entry.activeVersionLabel || entry.activeVersion) : '');
          })
          .catch(() => {
            /* list not reachable: unknown */
          });
        myPermissions(pageId)
          .then(r => {
            if (!cancelled) setCanEdit(r?.canEdit !== false);
          })
          .catch(() => {
            /* no verdict: do not block */
          });
      } catch (e: any) {
        if (!cancelled) setError(e?.response?.data?.message || e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      w.appBuilderPageId = undefined;
      clearReportValues();
      const state = store.getState();
      state.setContainers([], { pushToHistory: false, syncSelection: false });
      state.setSettings({});
      state.setPageQueries([] as any);
    };
  }, [pageId, store]);

  // queries edited in the Data tab make the report dirty too
  const firstQueries = useRef<unknown>(null);
  useEffect(() => {
    if (!loaded.current) return;
    if (firstQueries.current === null) {
      firstQueries.current = pageQueries;
      return;
    }
    if (firstQueries.current !== pageQueries) setDirty(true);
  }, [pageQueries]);

  const setReport = useCallback(
    (next: ReportSettings) => {
      const state = store.getState();
      state.setSettings(withReportSettings(state.settings as Record<string, any>, next));
      setDirty(true);
    },
    [store]
  );

  const setContainers = useCallback(
    (next: Container[]) => {
      store.getState().setContainers(next, { pushToHistory: true, syncSelection: true });
      setDirty(true);
    },
    [store]
  );

  const undo = useCallback(() => {
    store.getState().undo();
    setDirty(true);
  }, [store]);
  const redo = useCallback(() => {
    store.getState().redo();
    setDirty(true);
  }, [store]);

  const save = useCallback(
    async (comment?: string) => {
      const state = store.getState();
      state.setSettings(withReportSettings(state.settings as Record<string, any>, normalizeReport((state.settings as any)?.report, pageName)));
      const layoutJson = state.buildLayoutJson();
      try {
        const response = await state.savePageLayoutDraft({
          backendUrl: getBackendUrl(),
          headers: getAuthHeaders() as any,
          pageId,
          layoutJson,
          meta: comment ? { comment } : undefined
        });
        const minor = Number(response?.minorVersion);
        if (Number.isFinite(minor)) setVersionLabel(`0.${minor}`);
        setDirty(false);
        setError(null);
        return true;
      } catch (e: any) {
        setError(
          e instanceof PageChangedError
            ? i18next.t('reports.save.changed', { defaultValue: 'Someone else saved this report in the meantime. Reload it and apply your change again.' })
            : e?.response?.data?.message || e?.message || String(e)
        );
        return false;
      }
    },
    [store, pageId, pageName]
  );

  const publish = useCallback(async () => {
    if (dirty && !(await save())) return false;
    try {
      const response = await store.getState().publishPageLayoutVersion({ backendUrl: getBackendUrl(), headers: getAuthHeaders() as any, pageId });
      const v = Number(response?.activeVersion ?? response?.version);
      setPublishedLabel(Number.isFinite(v) && v >= 1000 ? `${Math.floor(v / 1000)}.${v % 1000}` : publishedLabel || '1.0');
      return true;
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || String(e));
      return false;
    }
  }, [dirty, save, store, pageId, publishedLabel]);

  /** "Test parameters": the server resolves the values (draft version), the queries run again with them. */
  const applyParams = useCallback(
    async (next: ParamRequest) => {
      setParams(next);
      try {
        const language = (i18next.resolvedLanguage || i18next.language || 'en').split('-')[0];
        const answer = await resolveParameters(pageId, next, language, 'draft');
        setResolved(answer);
        setParamsError(null);
        applyReportValues(answer.values || {}, answer.parameters || {}, { title: report.title || pageName, generatedAt });
        const state = store.getState();
        Object.keys(state.pageQueries || {}).forEach(name => {
          if (state.queryStates?.[name]?.lastRun || (state.pageQueries as any)[name]?.runOnLoad) void state.runPageQuery(name, { force: true });
        });
        return true;
      } catch (e: any) {
        const problems = Array.isArray(e?.body?.problems)
          ? `: ${e.body.problems.map((p: any) => p?.message || p?.parameter || JSON.stringify(p)).join(', ')}`
          : '';
        setParamsError(`${e?.message || String(e)}${problems}`);
        applyReportValues({}, {}, { title: report.title || pageName, generatedAt });
        return false;
      }
    },
    [pageId, report.title, pageName, generatedAt, store]
  );

  // resolve the defaults once the report is loaded (and whenever the parameter definitions change)
  const definitions = JSON.stringify(report.parameters);
  useEffect(() => {
    if (loading || error) return;
    void applyParams(params);
  }, [loading, definitions]);

  // the design: fixed, or the one of the reported tenant (auto)
  const tenantId = (() => {
    const p = parameterFor(report.parameters, 'tenant');
    return p ? resolved?.parameters?.[p.name]?.id : undefined;
  })();
  useEffect(() => {
    let cancelled = false;
    const profile = report.brand.profile;
    const load = profile && profile !== 'auto' ? getBrand(profile).catch(() => effectiveBrand(tenantId)) : effectiveBrand(tenantId);
    load
      .then(b => {
        if (!cancelled) setBrand(b);
      })
      .catch(() => {
        if (!cancelled) setBrand(null);
      });
    return () => {
      cancelled = true;
    };
  }, [report.brand.profile, tenantId]);

  return {
    loading,
    error,
    pageName,
    versionLabel,
    publishedLabel,
    canEdit,
    dirty,
    report,
    containers,
    setReport,
    setContainers,
    selection,
    setSelection,
    save,
    publish,
    params,
    resolved,
    paramsError,
    applyParams,
    brand,
    generatedAt,
    undo,
    redo
  };
};
