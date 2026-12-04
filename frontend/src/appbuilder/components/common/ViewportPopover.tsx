import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TOKEN_VARIABLES } from '../../utils/theme';

export function fitPopover(
  anchor: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>,
  viewport: { left: number; top: number; width: number; height: number },
  width = 320,
  height = 300
) {
  const margin = 8,
    gap = 6;
  const w = Math.max(0, Math.min(width, viewport.width - 2 * margin));
  const bottom = viewport.top + viewport.height - margin;
  const above = Math.max(0, Math.min(anchor.top, bottom) - gap - viewport.top - margin);
  const below = Math.max(0, bottom - Math.max(anchor.bottom, viewport.top + margin) - gap);
  const useBelow = below >= Math.min(height, above);
  const h = Math.max(0, Math.min(height, useBelow ? below : above));
  return {
    left: Math.max(viewport.left + margin, Math.min(anchor.left, viewport.left + viewport.width - margin - w)),
    top: Math.max(viewport.top + margin, Math.min(useBelow ? anchor.bottom + gap : anchor.top - gap - h, bottom - h)),
    width: w,
    maxHeight: h,
    openAbove: !useBelow
  };
}

/** Nonmodal anchored surface outside builder/grid clipping, retaining the anchor's inherited theme. */
export function ViewportPopover({
  anchorRef,
  onClose,
  id,
  label,
  testId,
  children,
  width = 320,
  height = 300
}: {
  anchorRef: React.RefObject<HTMLElement>;
  onClose: () => void;
  id: string;
  label: string;
  testId?: string;
  children: React.ReactNode;
  width?: number;
  height?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const focusedOnOpen = useRef(false);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    let frame: number | undefined;
    const update = () => {
      const anchor = anchorRef.current;
      if (!anchor?.isConnected) {
        onClose();
        return;
      }
      const vv = window.visualViewport;
      const viewport = { left: vv?.offsetLeft || 0, top: vv?.offsetTop || 0, width: vv?.width || window.innerWidth, height: vv?.height || window.innerHeight };
      const rect = anchor.getBoundingClientRect();
      const computed = getComputedStyle(anchor);
      const variables = new Set([...Object.values(TOKEN_VARIABLES).map(v => `--apb-${v}`), '--apb-radius-sm']);
      for (let element: HTMLElement | null = anchor; element; element = element.parentElement) {
        const css = getComputedStyle(element);
        for (let i = 0; i < css.length; i++) if (css[i].startsWith('--')) variables.add(css[i]);
        for (let i = 0; i < element.style.length; i++) if (element.style[i].startsWith('--')) variables.add(element.style[i]);
      }
      const inherited: Record<string, string> = {};
      for (const variable of variables) {
        let value = computed.getPropertyValue(variable).trim();
        // The ancestor fallback also supports style inheritance in DOM test runtimes.
        for (let parent = anchor.parentElement; !value && parent; parent = parent.parentElement)
          value = getComputedStyle(parent).getPropertyValue(variable).trim();
        if (value) inherited[variable] = value;
      }
      const { openAbove, ...bounds } = fitPopover(rect, viewport, width, height);
      const position = openAbove ? { ...bounds, top: undefined, bottom: window.innerHeight - bounds.top - bounds.maxHeight } : bounds;
      setStyle({
        ...inherited,
        ...position,
        fontFamily: computed.fontFamily,
        position: 'fixed',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        overflow: 'hidden',
        zIndex: 1000,
        color: 'var(--apb-text, #4a5058)',
        background: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.08)'
      });
    };
    const schedule = (event?: Event) => {
      if (event?.type === 'scroll' && event.target instanceof Node && panel.current?.contains(event.target)) return;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = undefined;
        update();
      });
    };
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !anchorRef.current?.contains(event.target)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchorRef.current?.focus();
      }
    };
    update();
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    vvListen('addEventListener');
    document.addEventListener('appbuilder-theme-changed', schedule);
    const observer = new MutationObserver(() => schedule());
    for (let element = anchorRef.current; element; element = element.parentElement)
      observer.observe(element, { attributes: true, attributeFilter: ['style', 'class'] });
    function vvListen(method: 'addEventListener' | 'removeEventListener') {
      window.visualViewport?.[method]('resize', schedule);
      window.visualViewport?.[method]('scroll', schedule);
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      vvListen('removeEventListener');
      document.removeEventListener('appbuilder-theme-changed', schedule);
    };
  }, [anchorRef, onClose, width, height]);
  useLayoutEffect(() => {
    if (style.visibility === 'hidden' || focusedOnOpen.current) return;
    panel.current?.querySelector<HTMLInputElement>('input')?.focus();
    focusedOnOpen.current = true;
  }, [style.visibility]);
  return createPortal(
    <div ref={panel} id={id} role="dialog" aria-label={label} aria-modal="false" data-testid={testId} style={style}>
      {children}
    </div>,
    document.body
  );
}
