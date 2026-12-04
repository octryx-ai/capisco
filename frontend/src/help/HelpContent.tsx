import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sanitizeHelpHtml } from './sanitize';
import './help.css';

const ASSET = /(^|\/)api\/help\/assets\/[\w-]+$/;
/** /api/... goes to the backend; an address that already carries the base path is used as it is. */
export const assetUrl = (backendUrl: string, src: string) => (src.startsWith('/api/') ? `${backendUrl}${src}` : src);
const HELP_LINK = /^\/help\/([a-z0-9-]{1,80})\/?$/;

/**
 * Help images are served to signed-in users only, and an <img> cannot send the
 * bearer token. So the picture is fetched with it and shown from a blob URL;
 * the address in the document stays the stable /api/help/assets/<uuid>.
 */
export function useAuthenticatedImages(root: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  useEffect(() => {
    const el = root.current;
    if (!el || typeof URL.createObjectURL !== 'function') return;
    const made: string[] = [];
    let active = true;
    el.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (!ASSET.test(src)) return;
      fetch(assetUrl(getBackendUrl(), src), { headers: getApiHeaders(false) })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!active || !blob) return;
          const url = URL.createObjectURL(blob);
          made.push(url);
          img.src = url;
        })
        .catch(() => { /* the alt text stands in */ });
    });
    return () => { active = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, deps);
}

/**
 * A screenshot at full size, over everything. Escape, the button or a click
 * anywhere closes it, and focus goes back to the picture it came from.
 */
export function ImageZoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t } = useTranslation();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    // The panel around would close on the same Escape - this one is only for the picture.
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    // The only control: Tab stays on it.
    if (e.key === 'Tab') { e.preventDefault(); closeRef.current?.focus(); }
  };
  const close = t('help.closeImage', { defaultValue: 'Close image' });
  return createPortal(
    <div className="apb-help-zoom" role="dialog" aria-modal="true" aria-label={alt || t('help.image', { defaultValue: 'Image' })}
         data-testid="help-image-zoom" onKeyDown={onKeyDown}
         onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <button ref={closeRef} type="button" className="apb-help-zoom__close" aria-label={close} title={close}
              onClick={(e) => { e.stopPropagation(); onClose(); }}>
        <X size={18} />
      </button>
      <img src={src} alt={alt} />
    </div>,
    document.body,
  );
}

/**
 * Published help HTML, cleaned once more and set in the house prose.
 *
 * @param onOpenHelp when given, a link to another help page (/help/<slug>)
 *        opens it in place - the panel keeps its history - instead of
 *        leaving the page the user is working on.
 */
export default function HelpContent({ html, onOpenHelp, onNavigate, className = '' }: {
  html: string; onOpenHelp?: (slug: string) => void; onNavigate?: () => void; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const clean = useMemo(() => sanitizeHelpHtml(html), [html]);
  useAuthenticatedImages(ref, [clean]);
  const [zoom, setZoom] = useState<{ src: string; alt: string; from: HTMLElement } | null>(null);
  const enlarge = t('help.enlargeImage', { defaultValue: 'Enlarge image' });

  // Every picture that is not a link opens large - reachable by keyboard as well.
  useEffect(() => {
    ref.current?.querySelectorAll('img').forEach((img) => {
      if (img.closest('a')) return;
      img.setAttribute('data-zoomable', '');
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      const alt = img.getAttribute('alt') || '';
      img.setAttribute('aria-label', alt ? `${enlarge}: ${alt}` : enlarge);
      img.setAttribute('title', enlarge);
    });
  }, [clean, enlarge]);

  const openZoom = (img: HTMLImageElement) =>
    setZoom({ src: img.currentSrc || img.src, alt: img.getAttribute('alt') || '', from: img });
  const closeZoom = () => {
    const from = zoom?.from;
    setZoom(null);
    requestAnimationFrame(() => from?.focus?.({ preventScroll: true }));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const img = e.target as HTMLElement;
    if (img.tagName !== 'IMG' || !img.hasAttribute('data-zoomable')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openZoom(img as HTMLImageElement); }
  };

  const onClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'IMG' && target.hasAttribute('data-zoomable') && ref.current?.contains(target)) {
      openZoom(target as HTMLImageElement);
      return;
    }
    const a = target.closest('a');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const href = a.getAttribute('href') || '';
    const help = href.match(HELP_LINK);
    if (help && onOpenHelp) { e.preventDefault(); onOpenHelp(help[1]); return; }
    // Inside the application: the router, not a full reload.
    if (href.startsWith('/') && !href.startsWith('//') && !ASSET.test(href)) { e.preventDefault(); navigate(href); onNavigate?.(); }
  };

  return (
    // Delegated: the links inside stay ordinary, keyboard-reachable anchors.
    <>
      <div ref={ref} className={`apb-prose ${className}`} onClick={onClick} onKeyDown={onKeyDown}
           dangerouslySetInnerHTML={{ __html: clean }} />
      {zoom && <ImageZoom src={zoom.src} alt={zoom.alt} onClose={closeZoom} />}
    </>
  );
}
