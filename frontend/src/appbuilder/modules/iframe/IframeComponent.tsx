import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, AlertTriangle, RefreshCw, Maximize2, Minimize2 } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { safeUrl } from '../../utils/safeHtml';

/**
 * Embed or open an external application. The URL is built from a template with placeholders; with fill 'window' the
 * app takes the rest of the window, and the full-screen button shows it alone until Esc.
 */

const DEFAULT_SANDBOX = 'allow-scripts allow-forms allow-popups allow-same-origin';

/** The page's scrolling area: the nearest ancestor that scrolls and is at least half the window high (a widget's own
 * small scroll box does not count), or null when the document itself scrolls. */
const scrollParent = (el: HTMLElement | null): HTMLElement | null => {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const overflow = getComputedStyle(p).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && p.clientHeight >= window.innerHeight / 2) return p;
  }
  return null;
};

/**
 * Height that fills the visible area below the frame's top edge (fill 'window') so the page does not scroll - the
 * embedded app taking the focus would otherwise scroll the page header away; follows resizes and content above.
 */
const useWindowFill = (enabled: boolean, box: React.RefObject<HTMLDivElement>, shown: string): number | null => {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const measure = () => {
      const el = box.current;
      if (!el) return;
      const scroller = scrollParent(el);
      const rect = el.getBoundingClientRect();
      const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const scrolled = scroller ? scroller.scrollTop : window.scrollY;
      const top = rect.top - viewTop + scrolled;
      // what the page shows below the frame: from its bottom to the end of the content (not of an empty area)
      const area = scroller || document.body;
      const pad = parseFloat(getComputedStyle(area).paddingBottom) || 0;
      const contentBottom = Array.from(area.children).reduce(
        (end, child) => Math.max(end, (child.getBoundingClientRect().bottom || 0) - viewTop + scrolled), 0) + pad;
      const below = Math.max(24, contentBottom - (top + (rect.height || 0)));
      setHeight(Math.max(420, Math.floor(viewHeight - top - below)));
    };
    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(document.body);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [enabled, box, shown]);
  return height;
};

export const IframeComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const mode = (props.mode as string) || 'inline';
  const openTarget = (props.openTarget as string) || 'tab';
  const listenSource = (props.listenTo as string) || 'capiscoSelectedRow';
  const requireSelection = props.requireSelection === 'true';
  const useSandbox = props.sandbox !== 'false';

  const [row, setRow] = useState<any>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const showHint = props.showHint !== 'false';

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  /** The whole widget (title bar and app) fills the screen; Esc or the same button returns to the page. */
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void box.current?.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  // A page parameter set later (a button's result, a selection) changes the address: render it again
  const [paramsVersion, setParamsVersion] = useState(0);
  useEffect(() => {
    const onParam = () => setParamsVersion(v => v + 1);
    document.addEventListener('page-param-changed', onParam);
    return () => document.removeEventListener('page-param-changed', onParam);
  }, []);

  // React to row selection: the URL usually depends on an id
  useEffect(() => {
    const read = () => setRow((window as any)[listenSource] ?? null);
    read();
    const onRowSelected = () => read();
    document.addEventListener('row-selected', onRowSelected);
    const interval = setInterval(read, 1000);
    return () => {
      document.removeEventListener('row-selected', onRowSelected);
      clearInterval(interval);
    };
  }, [listenSource]);

  const template = (props.url as string) || '';

  const url = useMemo(() => {
    if (!template) return '';
    const resolved = resolveAll(template, row).trim();
    // Unresolved placeholders produce broken URLs - better nothing then
    if (resolved.includes('${') || resolved.includes('{{')) return '';
    // A row value must not turn the frame into javascript: or data: content.
    return safeUrl(resolved) ?? '';
  }, [template, row, paramsVersion]);

  /** If a placeholder value is missing the URL is incomplete - do not load. */
  const missingValues = useMemo(() => {
    if (!template) return [];
    const names = Array.from(template.matchAll(/\$\{([^}]+)\}/g)).map(m => String(m[1]).trim());
    if (names.length === 0) return [];
    const resolvedSingle = names.filter(n => {
      const single = resolveAll('${' + n + '}', row);
      return !single || single.trim() === '';
    });
    return resolvedSingle;
  }, [template, row, paramsVersion]);

  const ready = !!url && missingValues.length === 0 && (!requireSelection || !!row);
  // measured again once the frame is there (it appears when its address is complete)
  const fillHeight = useWindowFill(props.fill === 'window' && !editMode, frameBox, ready ? url : '');

  const open = useCallback(() => {
    if (!ready) return;
    if (openTarget === 'window') {
      const w = parseInt(String(props.windowWidth || '1200'), 10);
      const h = parseInt(String(props.windowHeight || '800'), 10);
      window.open(
        url,
        props.windowName ? String(props.windowName) : '_blank',
        `noopener,noreferrer,width=${Number.isNaN(w) ? 1200 : w},height=${Number.isNaN(h) ? 800 : h}`
      );
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [ready, url, openTarget, props.windowWidth, props.windowHeight, props.windowName]);

  const label = resolveI18n(props.buttonLabel as string, t) || t('widget.iframe.openExternal', { defaultValue: 'Open the external application' });
  const title = resolveI18n(component.content || '', t);
  const height = fullscreen ? '100%' : fillHeight !== null ? `${fillHeight}px` : String(props.height || '100%');

  const button = (
    <button
      onClick={open}
      disabled={!ready}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 12px',
        fontSize: '14px',
        borderRadius: 'var(--apb-radius-sm)',
        border: '1px solid ' + (ready ? 'var(--cs-accent)' : 'var(--apb-border-field)'),
        background: ready ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
        color: ready ? 'var(--cs-on-accent, #fff)' : 'var(--apb-placeholder)',
        cursor: ready ? 'pointer' : 'not-allowed'
      }}
      title={ready ? url : t('widget.iframe.urlIncomplete', { defaultValue: 'The URL is not complete yet' })}
    >
      <ExternalLink size={14} /> {label}
    </button>
  );

  const hint = (text: string) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 12px',
        background: 'var(--cs-warn-soft)',
        border: '1px solid var(--cs-warn)',
        borderRadius: 'var(--apb-radius-sm)',
        color: 'var(--cs-warn-ink)',
        fontSize: '12px'
      }}
    >
      <AlertTriangle size={14} /> {text}
    </div>
  );

  return (
    <div ref={box} style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 8,
      ...(fullscreen ? { background: 'var(--apb-surface, #ffffff)', padding: 8 } : {}) }}>
      {(title || mode !== 'inline' || editMode) && (
        <div className="apb-iframe-head" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {title && <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>{title}</span>}
          {(mode === 'button' || mode === 'both') && button}
          {mode !== 'button' && ready && (
            <button
              onClick={() => setReloadKey(k => k + 1)}
              style={{
                color: 'var(--apb-text, #4a5058)',
                marginLeft: 'auto',
                border: '1px solid var(--apb-border, #e8e9ec)',
                background: 'var(--apb-surface, #ffffff)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '4px 6px',
                cursor: 'pointer'
              }}
              title={t('widget.iframe.reloadFrame', { defaultValue: 'Reload the frame' })}
            >
              <RefreshCw size={13} />
            </button>
          )}
          {mode !== 'button' && ready && (
            <button
              onClick={toggleFullscreen}
              aria-pressed={fullscreen}
              style={{
                color: 'var(--apb-text, #4a5058)',
                border: '1px solid var(--apb-border, #e8e9ec)',
                background: 'var(--apb-surface, #ffffff)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '4px 6px',
                cursor: 'pointer'
              }}
              title={fullscreen
                ? t('widget.iframe.exitFullscreen', { defaultValue: 'Back to the page (Esc)' })
                : t('widget.iframe.fullscreen', { defaultValue: 'Full screen' })}
            >
              {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
        </div>
      )}

      {editMode &&
        !template &&
        hint(
          t('widget.iframe.noUrl', {
            defaultValue: 'No URL configured. For example: https://service/orders?id=${order_id}'
          })
        )}

      {!editMode &&
        !ready &&
        template !== '' &&
        props.showHint !== 'false' &&
        props.showHint !== false &&
        hint(
          missingValues.length > 0
            ? t('widget.iframe.waitingFor', {
                defaultValue: 'Waiting for values for: {{fields}}',
                fields: missingValues.join(', ')
              })
            : t('widget.iframe.urlIncomplete', { defaultValue: 'The URL is not complete yet' })
        )}

      {mode !== 'button' &&
        (editMode ? (
          <div
            style={{
              flex: 1,
              minHeight: 80,
              border: '1px dashed var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--apb-muted)',
              fontSize: '12px',
              textAlign: 'center',
              padding: 8,
              wordBreak: 'break-all'
            }}
          >
            {template
              ? t('widget.iframe.frameOn', { defaultValue: 'Frame on: {{url}}', url: template })
              : t('widget.iframe.frameNoUrl', { defaultValue: 'Frame (set the URL in the properties)' })}
          </div>
        ) : ready ? (
          <div ref={frameBox} style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <iframe
            key={reloadKey}
            src={url}
            title={title || t('widget.iframe.embedded', { defaultValue: 'Embedded application' })}
            style={{
              color: 'var(--apb-text, #4a5058)',
              flex: 1,
              width: '100%',
              height,
              border: '1px solid var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              background: 'var(--apb-surface, #ffffff)'
            }}
            sandbox={useSandbox ? (props.sandboxFlags as string) || DEFAULT_SANDBOX : undefined}
            referrerPolicy="no-referrer"
            loading="lazy"
            allow="clipboard-read; clipboard-write; fullscreen"
          />
          </div>
        ) : null)}

      {mode !== 'button' && !editMode && ready && showHint && !fullscreen && (
        <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('props.iframe.blockedHint', { defaultValue: 'If nothing appears, the target application forbids embedding -' })}{' '}
          <button
            onClick={open}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--apb-primary, #2f5ba8)',
              cursor: 'pointer',
              padding: 0,
              fontSize: '11px',
              textDecoration: 'underline'
            }}
          >
            {t('widget.iframe.openInNewTab', { defaultValue: 'open in a new tab' })}
          </button>
        </div>
      )}
    </div>
  );
};

export default IframeComponent;
