import React, { useEffect, useState } from 'react';
import { cachedGet } from '../../utils/apiCache';
import { Navigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import ModuleHost from './ModuleHost';
import NotFound from '../Layout/NotFound/NotFound';
import AppBuilderViewer from '../../appbuilder/AppBuilderViewer';
import { appSlug, legacySlug, pageSlug } from '../../appbuilder/utils/slug';

/** The application an address segment names: its own address first, then the one its stored name gave it before. */
export const findAppByAddress = (apps, segment) =>
  (apps || []).find((a) => appSlug(a) === segment) || (apps || []).find((a) => legacySlug(a) === segment) || null;

/** The page of an application an address segment names, with the same order as findAppByAddress. */
export const findPageByAddress = (pages, segment) =>
  (pages || []).find((p) => pageSlug(p) === segment) || (pages || []).find((p) => legacySlug(p) === segment) || null;

const withoutTrailingSlash = (path) => (path && path.length > 1 ? path.replace(/\/+$/, '') : path);

/**
 * Layout-wide fallback: a path under an installed module's startPath mounts its UI bundle; a friendly address (see
 * utils/slug.ts) opens the application's page or, for the bare application address, its start page, and earlier
 * addresses lead to the current one. Anything else is a 404, while /appbuilder/{id}/view keeps its own route.
 */
const SmartCatchAll = () => {
  const location = useLocation();
  const { getApiHeaders, getBackendUrl } = useAuth();
  // undefined = loading, {module} | {pageId, appId} | null (=404)
  const [resolution, setResolution] = useState(undefined);
  // A different friendly route must never mount the previous page with the
  // new URL parameters while its own page ID is still being resolved.
  const target = resolution?.path === location.pathname ? resolution.target : undefined;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const path = location.pathname;
      const setTarget = target => setResolution({ path, target });
      try {
        // Stage 1: module prefix
        // Modules, applications and the application's pages at once: one after
        // the other they cost three sequential round trips before the
        // page's own layout could even start. Applications and pages are cached
        // (cachedGet), so the sidebar and a later lookup reuse them.
        const segments = path.split('/').filter(Boolean);
        const friendly = segments.length === 1 || segments.length === 2;
        const appsLoaded = friendly
          ? cachedGet(`${getBackendUrl()}/api/applications/mine`, getApiHeaders())
          : Promise.resolve([]);
        const appAndPages = appsLoaded.then(async (apps) => {
          const app = findAppByAddress(apps, segments[0]);
          if (!app || segments.length !== 2) return { app, pages: [] };
          const pages = await cachedGet(
            `${getBackendUrl()}/api/appbuilder/v2/applications/${app.id}/pages`, getApiHeaders());
          return { app, pages };
        });
        appAndPages.catch(() => undefined); // awaited below, or not needed at all
        const modules = await axios.get(`${getBackendUrl()}/api/modules`, { headers: getApiHeaders() });
        if (cancelled) return;
        const module = (modules.data || []).find((m) =>
          m.uiBundlePath && m.startPath &&
          (path === m.startPath || path.startsWith(`${m.startPath}/`)));
        if (module) { setTarget({ module }); return; }

        if (friendly) {
          const { app, pages } = await appAndPages;
          if (cancelled) return;
          if (app && segments.length === 1) {
            // Stage 2a: the application root opens its start page
            const start = app.type === 'EXTERNAL' ? `/external-app/${app.id}` : withoutTrailingSlash(app.startPath);
            if (start && start !== '/' && start !== `/${segments[0]}` && start !== `/${appSlug(app)}`) {
              setTarget({ redirect: start });
              return;
            }
          }
          if (app && segments.length === 2) {
            // Stage 2b: /app-address/page-address
            const page = findPageByAddress(pages, segments[1]);
            if (page) {
              const canonical = `/${appSlug(app)}/${pageSlug(page)}`;
              if (canonical !== withoutTrailingSlash(path)) {
                // reached by the address it had before: lead it to the current one
                setTarget({ redirect: canonical + location.search + location.hash });
                return;
              }
              // Remember the app context for the sidebar
              sessionStorage.setItem('currentAppId', String(app.id));
              setTarget({ pageId: page.id, appId: app.id });
              return;
            }
          }
        }
        setTarget(null);
      } catch (e) {
        if (!cancelled) setTarget(null);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [getBackendUrl, getApiHeaders, location.pathname]);

  if (target === undefined) {
    return <div className="p-6 text-sm text-gray-500 dark:text-gray-400">…</div>;
  }
  if (target === null) {
    return <NotFound />;
  }
  if (target.module) {
    return <ModuleHost module={target.module} />;
  }
  if (target.redirect) {
    return <Navigate to={target.redirect} replace />;
  }
  return <AppBuilderViewer pageIdOverride={String(target.pageId)} />;
};

export default SmartCatchAll;
