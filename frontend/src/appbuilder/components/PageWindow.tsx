import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, X } from 'lucide-react';
import { appUrl, BASE_PATH } from '../../basePath';
import AppBuilderViewer from '../AppBuilderViewer';
import { useInstanceDesign, instanceDesignStyle } from '../../components/Layout/instanceDesign';
import { PAGE_WINDOW_EVENT, viewPath, windowPath } from '../utils/pageWindow';
import './pageWindow.css';

/**
 * The side window a link with {"openIn": "window"} opens over the page, showing the linked page in an iframe on its
 * window route (see utils/pageWindow). Back uses the window's own history; on close the page underneath reloads its data.
 */
export const PageWindowHost: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const frame = useRef<HTMLIFrameElement>(null);
  const [win, setWin] = useState<{ href: string; title: string } | null>(null);
  const [title, setTitle] = useState('');

  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      if (typeof detail.href !== 'string' || !detail.href.startsWith('/appbuilder/')) return;
      setWin({ href: detail.href, title: String(detail.title || '') });
      setTitle(String(detail.title || ''));
    };
    // The page inside reports its own title (same origin only).
    const named = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'capisco-page-window-title') return;
      if (typeof e.data.title === 'string' && e.data.title.trim()) setTitle(e.data.title.trim());
    };
    window.addEventListener(PAGE_WINDOW_EVENT, open);
    window.addEventListener('message', named);
    return () => {
      window.removeEventListener(PAGE_WINDOW_EVENT, open);
      window.removeEventListener('message', named);
    };
  }, []);

  const close = useCallback(() => {
    setWin(null);
    document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { source: 'page-window' } }));
  }, []);

  const syncIframeTheme = useCallback(() => {
    try {
      const idoc = frame.current?.contentDocument;
      if (!idoc) return;
      const isDark = document.documentElement.classList.contains('dark');
      idoc.documentElement.classList.toggle('dark', isDark);
      idoc.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    } catch {
      /* another origin: ignore */
    }
  }, []);

  useEffect(() => {
    if (!win) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    const observer = new MutationObserver(syncIframeTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.removeEventListener('keydown', onKey);
      observer.disconnect();
    };
  }, [win, close, syncIframeTheme]);

  // The page inside names itself in its document title once it has loaded.
  const loaded = () => {
    syncIframeTheme();
    try {
      const doc = frame.current?.contentDocument;
      if (doc?.title && !win?.title) setTitle(doc.title);
      doc?.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Escape') close();
      });
    } catch {
      /* another origin: keep the link's title */
    }
  };
  const current = (): string => {
    try {
      const loc = frame.current?.contentWindow?.location;
      if (loc) {
        const path = BASE_PATH && loc.pathname.startsWith(BASE_PATH) ? loc.pathname.slice(BASE_PATH.length) : loc.pathname;
        return path + loc.search;
      }
    } catch {
      /* fall back to the opened link */
    }
    return windowPath(win?.href || '');
  };

  if (!win) return null;
  return (
    <div
      className="apb-page-window-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="apb-page-window" role="dialog" aria-modal="true" aria-label={title || t('pageWindow.title', { defaultValue: 'Window' })}>
        <header className="apb-page-window-bar">
          <button
            type="button"
            onClick={() => {
              try {
                frame.current?.contentWindow?.history.back();
              } catch {
                /* nothing to go back to */
              }
            }}
            aria-label={t('pageWindow.back', { defaultValue: 'Back' })}
            title={t('pageWindow.back', { defaultValue: 'Back' })}
          >
            <ArrowLeft size={16} />
          </button>
          <strong>{title}</strong>
          <button
            type="button"
            onClick={() => {
              const to = viewPath(current());
              setWin(null);
              navigate(to);
            }}
            title={t('pageWindow.openAsPage', { defaultValue: 'Open as page' })}
          >
            <ExternalLink size={16} />
            <span>{t('pageWindow.openAsPage', { defaultValue: 'Open as page' })}</span>
          </button>
          <button
            type="button"
            onClick={close}
            aria-label={t('pageWindow.close', { defaultValue: 'Close' })}
            title={t('pageWindow.close', { defaultValue: 'Close' })}
          >
            <X size={18} />
          </button>
        </header>
        <iframe ref={frame} className="apb-page-window-frame" src={appUrl(windowPath(win.href))} title={title || 'page'} onLoad={loaded} />
      </section>
    </div>
  );
};

/** Route /appbuilder/:pageId/window: the page alone, without sidebar and header, in the instance design. */
export const PageWindowFrame: React.FC = () => {
  const design = useInstanceDesign();
  const [presentation, setPresentation] = useState<{ preset?: string; themeStyle?: React.CSSProperties }>({});
  useEffect(() => {
    const syncTheme = () => {
      let isDark = false;
      try {
        if (window.parent && window.parent !== window) {
          isDark = window.parent.document.documentElement.classList.contains('dark');
        } else {
          isDark = localStorage.getItem('theme') === 'dark';
        }
      } catch {
        try {
          isDark = localStorage.getItem('theme') === 'dark';
        } catch {
          /* ignore */
        }
      }
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    };
    syncTheme();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'theme') syncTheme();
    };
    window.addEventListener('storage', onStorage);
    const update = (e: Event) => setPresentation((e as CustomEvent).detail || {});
    document.addEventListener('appbuilder-presentation', update);
    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('appbuilder-presentation', update);
    };
  }, []);
  return (
    <div
      style={{ ...(presentation.themeStyle || {}), ...instanceDesignStyle(design) }}
      className={`apb-instance-shell apb-page-window-page ${presentation.preset === 'workbench' ? 'apb-workbench-shell' : ''}`}
    >
      <AppBuilderViewer />
    </div>
  );
};
