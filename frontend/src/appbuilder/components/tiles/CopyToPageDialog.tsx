import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { DialogShell } from '../../../components/ui';
import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import { useAuth } from '../../../context/AuthContext';
import { showNotification } from '../../utils';
import type { EditablePage } from './copyToPage';
import { copyTileToPage, fetchEditablePages } from './copyToPage';
import { useTileName } from './TileDialogs';
import '../chartbuilder/chartBuilder.css';
import './tiles.css';

/**
 * Picks a page the user may edit (server list, EDIT only) and copies the tile into its draft as a new last section.
 * The server re-checks EDIT on save, and the target is not published.
 */
export const CopyToPageDialog: React.FC<{ component: ContainerComponent; currentPageId?: string; onClose: () => void }> = ({
  component,
  currentPageId,
  onClose
}) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const name = useTileName();
  const [pages, setPages] = useState<EditablePage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEditablePages(getBackendUrl(), getApiHeaders())
      .then(list => {
        if (!cancelled) setPages(list.filter(p => String(p.id) !== String(currentPageId)));
      })
      .catch(e => {
        if (!cancelled) setLoadError(e?.message || String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [getBackendUrl, getApiHeaders, currentPageId]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (pages || []).filter(p => !q || `${p.name} ${p.id}`.toLowerCase().includes(q)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [pages, search]);

  const copy = async () => {
    if (target === null) return;
    setBusy(true);
    setError(null);
    try {
      const page = pages?.find(p => p.id === target);
      await copyTileToPage({
        backendUrl: getBackendUrl(),
        headers: getApiHeaders(),
        targetPageId: target,
        tile: component,
        queries: useAppBuilderStore.getState().pageQueries,
        author: user?.username,
        comment: t('tiles.copy.comment', { defaultValue: 'Tile "{{tile}}" copied from page {{page}}', tile: name(component), page: currentPageId ?? '' })
      });
      showNotification(
        t('tiles.copy.done', { defaultValue: 'Copied to "{{page}}" - saved there as a draft, not published.', page: page?.name || target }),
        'success'
      );
      onClose();
    } catch (e: any) {
      const status = e?.response?.status;
      setError(
        status === 403
          ? t('tiles.copy.forbidden', { defaultValue: 'You may not edit that page.' })
          : e?.name === 'PageChangedError'
            ? t('tiles.copy.changed', { defaultValue: 'That page was changed just now - try again.' })
            : t('tiles.copy.failed', { defaultValue: 'Copying failed: {{reason}}', reason: e?.response?.data?.error || e?.message || String(e) })
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell open onClose={onClose} width="min(560px, 96vw)" labelledBy="apb-tile-copy-title">
      <div className="apb-tile-dialog">
        <div className="apb-tile-dialog__head">
          <h2 id="apb-tile-copy-title" className="apb-tile-dialog__title">
            {t('tiles.copy.title', { defaultValue: 'Copy "{{tile}}" to another page', tile: name(component) })}
          </h2>
          <button type="button" className="apb-cb-iconbtn" onClick={onClose} aria-label={t('editor.close', { defaultValue: 'Close' })}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="apb-tile-dialog__muted">
          {t('tiles.copy.hint', {
            defaultValue: 'The tile and the query it reads go to the end of the other page, as a draft. Only pages you may edit are listed.'
          })}
        </p>
        <input
          type="search"
          className="apb-tile-search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('tiles.copy.search', { defaultValue: 'Search pages' })}
          aria-label={t('tiles.copy.search', { defaultValue: 'Search pages' })}
        />
        {loadError ? (
          <p className="apb-cb-error" role="alert">
            {loadError}
          </p>
        ) : pages === null ? (
          <p className="apb-tile-dialog__muted" aria-live="polite">
            {t('tiles.copy.loading', { defaultValue: 'Loading pages …' })}
          </p>
        ) : shown.length === 0 ? (
          <p className="apb-tile-dialog__muted">{t('tiles.copy.empty', { defaultValue: 'No other page you may edit.' })}</p>
        ) : (
          <ul className="apb-tile-pages" role="radiogroup" aria-label={t('tiles.copy.pages', { defaultValue: 'Pages' })}>
            {shown.map(p => (
              <li key={p.id}>
                <label>
                  <input type="radio" name="apb-tile-copy-target" checked={target === p.id} onChange={() => setTarget(p.id)} />
                  <span>{p.name}</span>
                  <small>#{p.id}</small>
                </label>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="apb-cb-error" role="alert">
            {error}
          </p>
        )}
        <div className="apb-tile-dialog__actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="apb-cb-btn" onClick={onClose}>
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" className="apb-cb-btn apb-cb-btn--primary" disabled={target === null || busy} onClick={copy}>
            {busy ? t('tiles.copy.busy', { defaultValue: 'Copying …' }) : t('tiles.copy.button', { defaultValue: 'Copy' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};
