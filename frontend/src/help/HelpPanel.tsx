import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, useHref, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ExternalLink, HelpCircle, Pencil, Search, X } from 'lucide-react';
import { EmptyState, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import { HELP_WIDTH_STEP, useHelpWidth } from './helpWidth';
import { useHelpApi, uiLanguage, type HelpDocument, type HelpHit } from './api';
import { useHelpPanel, HELP_PANEL_ID } from './HelpState';
import { useContentLanguages, languageName } from './useContentLanguages';
import HelpDocumentView from './HelpDocumentView';

type Loaded = { state: 'loading' } | { state: 'empty' } | { state: 'error' } | { state: 'ready'; doc: HelpDocument };

/**
 * The help panel, docked on the right beside the page (no overlay, no focus trap), with dialog-like keyboard handling:
 * focus moves in on open and Escape returns it to the "?". It follows page changes to the matching documentation, and
 * its left edge can be dragged or moved with the arrow keys, with the width kept per user in this browser.
 */
export default function HelpPanel() {
  const panel = useHelpPanel();
  if (!panel?.open) return null;
  return <HelpPanelBody close={panel.close} />;
}

function HelpPanelBody({ close }: { close: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = uiLanguage(i18n.language);
  const api = useHelpApi();
  const here = useCurrentLocation();
  const { languages } = useContentLanguages();
  const titleId = useId();
  const searchId = useId();
  const root = useRef<HTMLElement>(null);
  const auth = useAuth() as any;
  const isAdmin = Boolean(auth?.hasRole?.('ADMIN'));
  const location = useLocation();
  const size = useHelpWidth(auth?.user?.username);

  // The Builder's floating edit button keeps its distance to whatever width the reader chose.
  useEffect(() => {
    const html = document.documentElement;
    html.style.setProperty('--apb-help-width', `${size.width}px`);
    return () => {
      html.style.removeProperty('--apb-help-width');
    };
  }, [size.width]);

  const [resolved, setResolved] = useState<Loaded>({ state: 'loading' });
  const [stack, setStack] = useState<string[]>([]);
  const [opened, setOpened] = useState<Loaded | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<HelpHit[] | null>(null);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  // Which page belongs here - again on every move.
  useEffect(() => {
    let active = true;
    setStack([]);
    setResolved(prev => (prev.state === 'ready' ? prev : { state: 'loading' }));
    api
      .resolveHelp({ pageId: here.pageId, menuItemId: here.menuItemId, applicationId: here.applicationId, lang })
      .then(doc => {
        if (active) setResolved(doc ? { state: 'ready', doc } : { state: 'empty' });
      })
      .catch(() => {
        if (active) setResolved({ state: 'error' });
      });
    return () => {
      active = false;
    };
  }, [api, here.pageId, here.menuItemId, here.applicationId, lang]);

  // A page opened from a link or a hit, on top of the resolved one.
  const top = stack[stack.length - 1];
  useEffect(() => {
    if (!top) {
      setOpened(null);
      return;
    }
    let active = true;
    setOpened({ state: 'loading' });
    api
      .helpPage(top, lang)
      .then(doc => {
        if (active) setOpened(doc ? { state: 'ready', doc } : { state: 'empty' });
      })
      .catch(() => {
        if (active) setOpened({ state: 'error' });
      });
    return () => {
      active = false;
    };
  }, [api, top, lang]);

  // Search, a quarter of a second after the last keystroke.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      api
        .searchHelp(q, lang)
        .then(list => {
          if (active) setHits(list);
        })
        .catch(() => {
          if (active) setHits([]);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, query, lang]);

  const openSlug = (slug: string) => {
    setQuery('');
    setHits(null);
    setStack(s => [...s, slug]);
  };
  const back = () => setStack(s => s.slice(0, -1));
  const shown = top ? opened : resolved;
  const shownDoc = shown?.state === 'ready' ? shown.doc : null;
  // The reader page in a tab of its own, with the way back to the page the reader was on.
  const from = location.pathname.startsWith('/help') ? '' : `?from=${encodeURIComponent(location.pathname + location.search)}`;
  const ownWindow = useHref(shownDoc ? `/help/${shownDoc.slug}${from}` : '/help');

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    // First Escape empties the search, the next one closes - as everywhere else.
    if (query) setQuery('');
    else close();
  };

  const searching = hits !== null;
  const iconButton = 'btn-icon';

  return (
    <aside
      id={HELP_PANEL_ID}
      ref={root}
      tabIndex={-1}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      data-testid="help-panel"
      className="apb-help-panel fixed inset-0 z-40 flex flex-col sm:relative sm:inset-auto sm:z-auto sm:flex-shrink-0 border-l border-gray-200
        dark:border-gray-700 outline-none"
      style={{ background: 'var(--apb-surface)', color: 'var(--apb-text)', ['--apb-help-width' as any]: `${size.width}px` }}
    >
      <ResizeHandle width={size.width} min={size.min} max={size.max} onChange={size.set} onReset={size.reset} />
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-700" style={{ padding: '12px 12px 12px 16px', minHeight: '57px' }}>
        {top && !searching ? (
          <button
            type="button"
            className={iconButton}
            onClick={back}
            aria-label={t('help.back', { defaultValue: 'Back' })}
            title={t('help.back', { defaultValue: 'Back' })}
          >
            <ArrowLeft size={16} />
          </button>
        ) : (
          <HelpCircle size={16} aria-hidden="true" style={{ color: 'var(--apb-muted)' }} />
        )}
        <h2 id={titleId} className="flex-1" style={{ fontSize: 'var(--apb-text-body)', fontWeight: 600, color: 'var(--apb-heading)' }}>
          {t('help.title', { defaultValue: 'Help' })}
        </h2>
        {shownDoc && isAdmin && (
          <Link
            to={`/system/help/${encodeURIComponent(shownDoc.uuid)}`}
            className={iconButton}
            data-testid="help-edit"
            aria-label={t('help.edit', { defaultValue: 'Edit this help page' })}
            title={t('help.edit', { defaultValue: 'Edit this help page' })}
          >
            <Pencil size={16} />
          </Link>
        )}
        {shownDoc && (
          <a
            href={ownWindow}
            target="_blank"
            rel="noopener"
            className={iconButton}
            aria-label={t('help.openInWindow', { defaultValue: 'Open in its own window' })}
            title={t('help.openInWindow', { defaultValue: 'Open in its own window' })}
          >
            <ExternalLink size={16} />
          </a>
        )}
        <button
          type="button"
          className={iconButton}
          onClick={close}
          aria-label={t('help.close', { defaultValue: 'Close help' })}
          title={t('help.close', { defaultValue: 'Close help' })}
        >
          <X size={16} />
        </button>
      </div>

      <div style={{ padding: '12px 16px 0' }}>
        <label htmlFor={searchId} className="sr-only">
          {t('help.search', { defaultValue: 'Search help' })}
        </label>
        <div className="relative">
          <Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--apb-muted)' }} />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('help.search', { defaultValue: 'Search help' })}
            className="input w-full"
            style={{ paddingLeft: '32px' }}
            autoComplete="off"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto" style={{ padding: '16px 16px 24px' }} aria-live="polite">
        {searching ? (
          <SearchHits hits={hits} onOpen={openSlug} />
        ) : !shown || shown.state === 'loading' ? (
          <Loading inline label={null} />
        ) : shown.state === 'ready' ? (
          <HelpDocumentView
            key={shown.doc.uuid}
            title={shown.doc.title}
            html={shown.doc.html}
            fallbackLanguage={shown.doc.fallback ? languageName(languages, lang) : null}
            onOpenHelp={openSlug}
            // On a phone the panel covers the page; following a link means going there.
            onNavigate={() => {
              if (window.matchMedia?.('(max-width: 639px)').matches) close();
            }}
          />
        ) : shown.state === 'error' ? (
          <EmptyState
            icon={HelpCircle}
            title={t('help.loadFailed', { defaultValue: 'Help could not be loaded' })}
            description={t('help.tryAgain', { defaultValue: 'Please try again in a moment.' })}
          />
        ) : (
          <EmptyState
            icon={HelpCircle}
            title={t('help.noneHere', { defaultValue: 'No help for this page yet' })}
            description={t('help.searchInstead', { defaultValue: 'Search above to find other help pages.' })}
          />
        )}
      </div>
    </aside>
  );
}

/**
 * The panel's left edge, to drag wider or narrower. A window splitter for the
 * keyboard too: it takes focus, the arrow keys move it (left = wider, as the
 * edge moves), Home and End go to the narrowest and widest, a double click
 * goes back to the default width.
 */
export function ResizeHandle({
  width,
  min,
  max,
  onChange,
  onReset
}: {
  width: number;
  min: number;
  max: number;
  onChange: (px: number, persist?: boolean) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const drag = useRef<{ x: number; width: number; last: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    // While dragging nothing on the page gets selected and the cursor stays the resize cursor everywhere.
    const body = document.body.style;
    const before = { userSelect: body.userSelect, cursor: body.cursor };
    body.userSelect = 'none';
    body.cursor = 'col-resize';
    return () => {
      body.userSelect = before.userSelect;
      body.cursor = before.cursor;
    };
  }, [dragging]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // No preventDefault: it would swallow the double click that resets the width.
    drag.current = { x: e.clientX, width, last: width };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* the move events still arrive here */
    }
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // The edge is on the left: moving it left makes the panel wider.
    d.last = d.width + (d.x - e.clientX);
    onChange(d.last, false);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* already released */
    }
    // Remembered once, when the reader lets go.
    onChange(d.last, true);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? HELP_WIDTH_STEP * 4 : HELP_WIDTH_STEP;
    const next = e.key === 'ArrowLeft' ? width + step : e.key === 'ArrowRight' ? width - step : e.key === 'Home' ? min : e.key === 'End' ? max : null;
    if (next === null) return;
    e.preventDefault();
    onChange(next, true);
  };

  const label = t('help.resize', { defaultValue: 'Help panel width' });
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={HELP_PANEL_ID}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={t('help.resizeHint', { defaultValue: 'Drag to change the width, double-click to reset' })}
      data-testid="help-resize"
      data-dragging={dragging ? '' : undefined}
      className="apb-help-resize"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}

function SearchHits({ hits, onOpen }: { hits: HelpHit[]; onOpen: (slug: string) => void }) {
  const { t } = useTranslation();
  if (!hits.length) {
    return <EmptyState icon={Search} title={t('help.noResults', { defaultValue: 'Nothing found' })} description={null} />;
  }
  return (
    <ul aria-label={t('help.results', { defaultValue: 'Search results' })} className="-mx-2">
      {hits.map(hit => (
        <li key={hit.uuid}>
          <button
            type="button"
            onClick={() => onOpen(hit.slug)}
            className="w-full text-left rounded-md px-2 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <span className="block" style={{ fontSize: 'var(--apb-text-body)', fontWeight: 600, color: 'var(--apb-heading)' }}>
              {hit.title}
            </span>
            {hit.snippet && (
              <span className="block line-clamp-2" style={{ fontSize: 'var(--apb-text-label)', color: 'var(--apb-muted)', marginTop: '2px' }}>
                {hit.snippet}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
