import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppBuilderStore } from '../store';
import { getAuthHeaders, getBackendUrl } from '../utils/backend';
import { ADD_TILE, requestAddTile } from '../components/tiles/tileEvents';
import type { AddTileDetail } from '../components/tiles/tileEvents';
import type { StartersDetail, StartTab } from './events';
import { OPEN_STARTERS, accessOf, rememberAddTarget, setStartAccess } from './events';

const StartersDialog = lazy(() => import('./StartersDialog'));

/** ?start=templates - how "Create page" in the page list hands a new page over. */
export const START_PARAM = 'start';

/**
 * Mounted once in the App Builder: asks the server who may use templates and the import on this page
 * (GET /pages/{id}/permissions/mine - EDIT or ADMIN, never a caller held to some tenants), and opens the window when
 * asked (event, or the start parameter of a new page). Saving stays with the page bar and the server's checks.
 */
export const StartersHost: React.FC<{ pageId?: string }> = ({ pageId }) => {
  const [open, setOpen] = useState<StartersDetail | null>(null);
  const datasets = useAppBuilderStore(s => s.datasets);
  const location = useLocation();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setStartAccess({ edit: false, admin: false });
    setReady(false);
    if (!pageId) return;
    let cancelled = false;
    fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${encodeURIComponent(pageId)}/permissions/mine`, {
      headers: getAuthHeaders(false),
      credentials: 'include'
    })
      .then(r => (r.ok ? r.json() : null))
      .then(rights => {
        if (!cancelled) {
          setStartAccess(accessOf(rights));
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStartAccess({ edit: false, admin: false });
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
      setStartAccess({ edit: false, admin: false });
    };
  }, [pageId]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<StartersDetail>).detail;
      if (!detail) return;
      const store = useAppBuilderStore.getState();
      if (store.mode !== 'edit') store.setMode('edit');
      setOpen(detail);
    };
    const onAdd = (e: Event) => rememberAddTarget((e as CustomEvent<AddTileDetail>).detail);
    document.addEventListener(OPEN_STARTERS, onOpen);
    document.addEventListener(ADD_TILE, onAdd);
    return () => {
      document.removeEventListener(OPEN_STARTERS, onOpen);
      document.removeEventListener(ADD_TILE, onAdd);
    };
  }, []);

  // a new page from the page list: open once its layout is there, then drop the parameter (a reload starts plainly)
  const start = new URLSearchParams(location.search).get(START_PARAM);
  const loading = useAppBuilderStore(s => !!s.loading?.page);
  useEffect(() => {
    if (!ready || loading || start !== 'templates') return;
    const params = new URLSearchParams(location.search);
    params.delete(START_PARAM);
    navigate({ pathname: location.pathname, search: params.toString() ? `?${params}` : '' }, { replace: true });
    const empty = !useAppBuilderStore.getState().containers.some(c => c.components?.length);
    const store = useAppBuilderStore.getState();
    if (store.mode !== 'edit') store.setMode('edit');
    setOpen({ tab: start, page: empty });
  }, [ready, loading, start]);

  if (!open) return null;
  const close = () => setOpen(null);
  const onTab = (tab: StartTab) => {
    if (tab === 'tile') {
      close();
      requestAddTile(open.target || {});
      return;
    }
    setOpen({ ...open, tab });
  };
  return (
    <Suspense fallback={null}>
      <StartersDialog tab={open.tab} target={open.target} page={!!open.page} datasets={datasets || []} onTab={onTab} onClose={close} />
    </Suspense>
  );
};
