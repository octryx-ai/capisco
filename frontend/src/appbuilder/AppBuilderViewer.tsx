import { prefetchFromLayout } from './services/layoutPrefetch';
import { earlyFetch } from '../services/earlyResponses';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useAppBuilderStore } from './store';
import EventManager from './events/EventManager';

// Events (e.g. a button onClick) have to work in viewer/embed mode too
EventManager.setStore(useAppBuilderStore);
// Register the customer-defined widgets in the viewer too
import('./modules/customwidget/loadCustomWidgets').then(({ loadCustomWidgets }) => {
  void loadCustomWidgets();
});
import { usePageDataBridge } from './hooks/usePageData';
import { useRoutePageParams } from './hooks/useRoutePageParams';
import { clearSelection, clearFilters } from './utils/selection';
import { registerDynamicTab } from './utils/dynamicTabs';
import { resolveSidebarTabTitle } from './utils/sidebarTabTitle';
import { resolveI18n } from './utils/textResolve';
import { translateLayout } from './utils/layoutTranslation';
import { friendlyPageUrl } from './utils/slug';
import type { PageQueryDef } from './store/slices/pageQuerySlice';
import { hasPageContext } from './utils/pageContext';
import { Canvas } from './components/canvas';
import { useAuth } from '../context/AuthContext';
import { serverError } from './utils/serverError';
import { PageIdentityContext } from './hooks/PageIdentityContext';
import { inPageWindow } from './utils/pageWindow';
import { ChartDrillHost } from './components/chartbuilder/ChartDrillHost';
import { CrossFilterHost } from './crossfilter/CrossFilterHost';
import './widgetFrame.css';

/**
 * Read-only viewer for published App Builder pages (the end-user view).
 * - Loads the ACTIVE (published) version via
 *   GET /api/appbuilder/v2/pages/{id}/layout?published=true
 * - Exposes URL query parameters as page parameters
 *   (window.appBuilderPageParams), usable in queries and templates as
 *   ${param.x}
 * - Renders through the existing canvas in preview mode (no editor chrome)
 */
const AppBuilderViewerContent: React.FC<{ pageIdOverride?: string }> = ({ pageIdOverride }) => {
  const { t, i18n: i18nHook } = useTranslation();
  const i18n = i18nHook ?? i18next;
  // The layout as typed in the App Builder; shown translated into the viewer's language (see layoutTranslation).
  const typedLayout = useRef<{ name: string; containers: any[]; settings: Record<string, string> } | null>(null);
  const lookupText = (key: string) => (typeof i18n?.t === 'function' ? i18n.t(key, { keySeparator: false, defaultValue: '' }) : '') || undefined;
  const params = useParams<{ pageId: string }>();
  // Friendly URLs (/app-name/page-name) pass the resolved id in as a prop; the
  // classic route /appbuilder/{id}/view uses the params.
  const pageId = pageIdOverride ?? params.pageId;
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth() as any;
  const setContainers = useAppBuilderStore(state => state.setContainers);
  const setSettings = useAppBuilderStore(state => state.setSettings);
  const pageSettings = useAppBuilderStore(state => state.settings);
  const setMode = useAppBuilderStore(state => state.setMode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [forbidden, setForbidden] = useState<boolean>(false);
  const [loadedPageKey, setLoadedPageKey] = useState('');
  const [pageQueries, setPageQueries] = useState<PageQueryDef[]>([]);

  const routeContextReady = useRoutePageParams(pageId, location.search);

  // Row selection and filter values belong to the PAGE, not to the browser
  // window. Both live globally on window; without this clean-up the next page
  // took the previous page's selection with it and filled its charts from it
  // although nobody had selected anything there (see utils/selection).
  useEffect(() => {
    clearSelection();
    clearFilters();
    return () => {
      clearSelection();
      clearFilters();
    };
  }, [pageId]);

  // Provide the current page id: widgets (e.g. AG Grid user settings) need it
  // when it is not passed down as a prop.
  useEffect(() => {
    const numeric = parseInt(String(pageId), 10);
    (window as any).appBuilderPageId = Number.isFinite(numeric) ? numeric : undefined;
    // The viewer reads through the statements registered in the published page (utils/registeredQuery).
    (window as any).appBuilderRegistered = true;
    // Told, not polled: the help panel re-resolves on this (useCurrentLocation).
    document.dispatchEvent(new CustomEvent('appbuilder-page-changed'));
    return () => {
      (window as any).appBuilderRegistered = false;
      (window as any).appBuilderPageId = undefined;
      document.dispatchEvent(new CustomEvent('appbuilder-page-changed'));
    };
  }, [pageId]);

  // Query layer: register the definitions, perform the startup runs and react
  // to selection/filter/data changes.
  // enabled deliberately depends only on forbidden: if it also depended on the
  // loading flag, the clean-up would run on every change and discard the
  // definitions.
  usePageDataBridge(
    pageQueries,
    !forbidden && loadedPageKey === `${pageId}:${location.search}` && hasPageContext(pageSettings, new URLSearchParams(location.search))
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        setForbidden(false);
        const backendUrl = typeof auth?.getBackendUrl === 'function' ? auth.getBackendUrl() : process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
        const headers = typeof auth?.getApiHeaders === 'function' ? auth.getApiHeaders() : {};
        const resp = await earlyFetch(`${backendUrl}/api/appbuilder/v2/pages/${pageId}/layout?published=true`, {
          headers,
          credentials: 'include'
        });
        if (resp.status === 403) {
          // The page's VIEW permission is missing (role/group/owner) - a clear
          // message instead of a raw error
          if (!cancelled) {
            setForbidden(true);
            setError(null);
          }
          return;
        }
        if (!resp.ok) {
          throw await serverError(resp);
        }
        const payload = await resp.json();
        if (cancelled) return;
        // Resolve the canonical route before mounting query consumers. The
        // friendly route owns its own viewer; starting the numeric route's
        // queries first duplicated expensive SQL during that handover.
        if (!pageIdOverride && !inPageWindow()) {
          const friendly = friendlyPageUrl(payload?.applicationSlug || payload?.applicationName, payload?.name, payload?.slug);
          if (friendly && friendly !== location.pathname) {
            // The hash stays: "#<section>" deep links must survive the redirect to the friendly URL.
            navigate(friendly + location.search + location.hash, { replace: true });
            return;
          }
        }
        const layoutJson = payload?.layoutJson || '{"containers":[]}';
        // Reference lists and saved filter sets of the tiles start now, in
        // parallel, not one round trip after the other once they have mounted.
        prefetchFromLayout(pageId, layoutJson);
        const parsed = JSON.parse(layoutJson);
        const containers = Array.isArray(parsed?.containers) ? parsed.containers : [];
        // Named page queries (the query layer): defined once, used by several widgets
        const queries: PageQueryDef[] = Array.isArray(parsed?.queries) ? parsed.queries : [];
        // Page settings (canvas width, outer spacing) live in the layout. They
        // were never read here - so the view simply ignored a stored width.
        const settings =
          parsed?.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings) ? (parsed.settings as Record<string, string>) : {};
        // Texts typed into the builder in the viewer's language, where a translation exists.
        typedLayout.current = { name: String(payload?.name || ''), containers, settings };
        const shown = translateLayout({ containers, settings }, payload?.name, lookupText);
        if (!cancelled) {
          if (containers.length === 0) {
            setError(t('editor.noPublishedVersion', { defaultValue: 'This page has no published version yet.' }));
          }
          setMode('preview');
          setPageQueries(queries);
          setSettings(shown.settings);
          setLoadedPageKey(`${pageId}:${location.search}`);
          setContainers(shown.containers, { pushToHistory: false, syncSelection: false });
          // Report the visited page as a dynamic menu tab (the sidebar hides
          // entries that already exist as a static menu item)
          // A page in a window is no visit of its own: no sidebar tab.
          if (inPageWindow()) {
            // The window bar shows what the page calls itself (e.g. "Person 4972 ** 99"), not the link text.
            try {
              window.parent.postMessage(
                {
                  type: 'capisco-page-window-title',
                  title: resolveSidebarTabTitle(
                    resolveI18n(shown.settings.sidebarTabTitleTemplate, t),
                    location.search,
                    resolveI18n(shown.settings.title, t) || String(payload?.name || '')
                  )
                },
                window.location.origin
              );
            } catch {
              /* no host listening */
            }
          }
          if (!inPageWindow()) {
            const numericPageId = Number(pageId);
            registerDynamicTab({
              title: resolveSidebarTabTitle(resolveI18n(shown.settings.sidebarTabTitleTemplate, t), location.search, String(payload?.name || `Page ${pageId}`)),
              icon: settings.sidebarTabIcon || undefined,
              path: location.pathname + location.search,
              ...(Number.isSafeInteger(numericPageId) && numericPageId > 0 ? { pageId: numericPageId } : {})
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            t('editor.pageLoadFailed', { defaultValue: 'The page could not be loaded: {{reason}}', reason: err instanceof Error ? err.message : String(err) })
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
      typedLayout.current = null;
      setContainers([], { pushToHistory: false, syncSelection: false });
      // Reset the settings too, otherwise the next page carries the previous
      // page's canvas width.
      setSettings({});
      setMode('edit');
    };
    // location.search belongs here: the same page with different context
    // parameters is a new view (fresh query runs + its own menu tab).
  }, [pageId, location.search]);

  // Language switched, or its texts arrived: show the same page again in the viewer's language - without reloading
  // it, so filters, selections and inputs stay.
  useEffect(() => {
    const retranslate = () => {
      const typed = typedLayout.current;
      if (!typed) return;
      const shown = translateLayout({ containers: typed.containers, settings: typed.settings }, typed.name, lookupText);
      setSettings(shown.settings);
      setContainers(shown.containers, { pushToHistory: false, syncSelection: false });
    };
    if (typeof i18n?.on !== 'function') return undefined;
    i18n.on('languageChanged', retranslate);
    i18n.on('added', retranslate);
    return () => {
      i18n.off('languageChanged', retranslate);
      i18n.off('added', retranslate);
    };
  }, [i18n]);

  const isAdmin = Array.isArray(auth?.user?.roles) && auth.user.roles.some((r: string) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  // Register this page with the status footer bar so "Edit page" sits cleanly inline
  // instead of floating over page content and overlapping the footer telemetry.
  useEffect(() => {
    if (!isAdmin || !pageId || loading || forbidden || error) return undefined;
    const win = window as unknown as {
      __capiscoEditablePages?: Array<{ token: symbol; pageId: string; label: string; title: string }>;
    };
    const token = Symbol('editable-page');
    const entry = {
      token,
      pageId: String(pageId),
      label: t('editor.editPage', { defaultValue: 'Edit page' }),
      title: t('editor.editInAppBuilder', { defaultValue: 'Edit this page in the App Builder' })
    };
    win.__capiscoEditablePages = [...(win.__capiscoEditablePages || []), entry];
    window.dispatchEvent(new CustomEvent('capisco-editable-page-changed'));
    return () => {
      win.__capiscoEditablePages = (win.__capiscoEditablePages || []).filter(item => item.token !== token);
      window.dispatchEvent(new CustomEvent('capisco-editable-page-changed'));
    };
  }, [isAdmin, pageId, loading, forbidden, error, t]);

  if (loading || !routeContextReady || (!forbidden && !error && loadedPageKey !== `${pageId}:${location.search}`)) {
    return (
      <div style={{ padding: '32px', color: 'var(--apb-muted)', fontSize: '14px' }}>{t('editor.loadingPage', { defaultValue: 'The page is loading...' })}</div>
    );
  }

  if (forbidden) {
    return (
      <div style={{ padding: '32px' }}>
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: 'color-mix(in srgb, var(--cs-warn) 12%, var(--apb-surface))',
            border: '1px solid color-mix(in srgb, var(--cs-warn) 40%, var(--apb-surface))',
            borderRadius: 'var(--apb-radius)',
            color: 'color-mix(in srgb, var(--cs-warn) 65%, var(--apb-heading))',
            fontSize: '14px',
            maxWidth: 640
          }}
        >
          <strong>{t('editor.noPagePermission', { defaultValue: 'No permission for this page.' })}</strong>
          <div style={{ marginTop: 6 }}>
            {t('editor.noPagePermissionHelp', {
              defaultValue: 'Viewing this page is restricted to certain roles or groups. Please contact the page owner or an administrator.'
            })}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '32px' }}>
        <div
          style={{
            padding: '12px 16px',
            backgroundColor: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
            border: '1px solid color-mix(in srgb, var(--cs-danger) 35%, var(--apb-surface))',
            borderRadius: 'var(--apb-radius)',
            color: 'color-mix(in srgb, var(--cs-danger) 70%, var(--apb-heading))',
            fontSize: '14px'
          }}
        >
          {error}
        </div>
      </div>
    );
  }

  return (
    <div style={{ color: 'var(--apb-text)', height: '100%', overflow: 'auto', backgroundColor: 'var(--apb-surface-sunken)', position: 'relative' }}>
      <Canvas />
      <ChartDrillHost />
      <CrossFilterHost />
    </div>
  );
};

const AppBuilderViewer: React.FC<{ pageIdOverride?: string }> = props => {
  const location = useLocation();
  const params = useParams<{ pageId: string }>();
  // A different compound identity is a fresh query scope, even on the same page.
  const id = Number(props.pageIdOverride || params.pageId);
  return (
    <PageIdentityContext.Provider value={Number.isSafeInteger(id) && id > 0 ? id : null}>
      <AppBuilderViewerContent key={`${props.pageIdOverride || params.pageId}:${location.search}`} {...props} />
    </PageIdentityContext.Provider>
  );
};
export default AppBuilderViewer;
