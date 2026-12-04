import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelRight, X } from 'lucide-react';
import type { Container } from '../../types';
import { resolveBindingString, useBindingContext } from '../../utils/binding';
import { resolveI18n } from '../../utils/textResolve';
import { CLOSE_DRAWER_EVENT, DrawerBindingContext, OPEN_DRAWER_EVENT, drawerWidthOf } from '../../utils/drawerContext';
import './drawer.css';

export const isDrawerContainer = (container: Pick<Container, 'presentation'>): boolean => container.presentation === 'drawer';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** drawerTitle: {{...}} bindings (incl. {{drawer.x}}) first, then a 't:' key. */
const useDrawerTitle = (raw: string | undefined, data: Record<string, any> | null): string => {
  const { t } = useTranslation();
  const ctx = useBindingContext();
  const text = String(raw || '');
  const bound = text.includes('{{') ? resolveBindingString(text, { ...ctx, drawer: data }) : text;
  return resolveI18n(typeof bound === 'string' ? bound : String(bound ?? ''), t);
};

/**
 * Viewer side of Container.presentation 'drawer': a side panel over a dimmed page, opened by 'appbuilder-open-drawer' {target: <id>, data?} and closed
 * by 'appbuilder-close-drawer' {target} (none = all), Escape, its close button or the backdrop.
 * The children mount on open and unmount on close, so a form inside starts fresh for every record.
 */
export const DrawerContainer: React.FC<{ container: Container; children: React.ReactNode }> = ({ container, children }) => {
  const { t } = useTranslation();
  const [state, setState] = useState<{ open: boolean; data: Record<string, any> | null }>({ open: false, data: null });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = `apb-drawer-title-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const id = container.id;

  const close = useCallback(() => setState(previous => (previous.open ? { open: false, data: null } : previous)), []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!detail || String(detail.target ?? '') !== id) return;
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement && !panelRef.current?.contains(document.activeElement))
        returnFocus.current = document.activeElement;
      const data = detail.data && typeof detail.data === 'object' && !Array.isArray(detail.data) ? detail.data : null;
      setState({ open: true, data });
    };
    const onClose = (event: Event) => {
      const target = (event as CustomEvent).detail?.target;
      if (target !== undefined && target !== null && target !== '' && String(target) !== id) return;
      close();
    };
    document.addEventListener(OPEN_DRAWER_EVENT, onOpen);
    document.addEventListener(CLOSE_DRAWER_EVENT, onClose);
    return () => {
      document.removeEventListener(OPEN_DRAWER_EVENT, onOpen);
      document.removeEventListener(CLOSE_DRAWER_EVENT, onClose);
    };
  }, [id, close]);

  useEffect(() => {
    if (!state.open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      const back = returnFocus.current;
      returnFocus.current = null;
      if (back && back.isConnected) back.focus();
    };
  }, [state.open, close]);

  // Keep Tab inside the dialog while it is open.
  const trapTab = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0],
      last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const title = useDrawerTitle(container.drawerTitle, state.data);
  if (!state.open) return null;
  const side = container.drawerSide === 'left' ? 'left' : 'right';
  const width = drawerWidthOf(container.drawerWidth);

  return (
    <div className="apb-drawer-root" data-drawer={id}>
      <div className="apb-drawer-backdrop" data-testid={`drawer-backdrop-${id}`} onClick={close} />
      <div
        ref={panelRef}
        className={`apb-drawer-panel apb-drawer-${side}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapTab}
        style={{ width: `min(${width}px, 92vw)` }}
      >
        <div className="apb-drawer-header">
          <h2 id={titleId} className="apb-drawer-title">
            {title || t('editor.drawer', { defaultValue: 'Drawer' })}
          </h2>
          <button type="button" className="apb-drawer-close" onClick={close} aria-label={t('editor.drawerClose', { defaultValue: 'Close panel' })}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="apb-drawer-body">
          <DrawerBindingContext.Provider value={{ id, data: state.data }}>{children}</DrawerBindingContext.Provider>
        </div>
      </div>
    </div>
  );
};

/**
 * Editor side: the drawer stays in the canvas so it can be edited, marked with
 * a badge that says how it appears in the viewer.
 */
export const DrawerEditFrame: React.FC<{ container: Container; children: React.ReactNode }> = ({ container, children }) => {
  const { t } = useTranslation();
  const side = container.drawerSide === 'left' ? t('editor.drawerSideLeft', { defaultValue: 'Left' }) : t('editor.drawerSideRight', { defaultValue: 'Right' });
  return (
    <div className="apb-drawer-edit" data-drawer-edit={container.id}>
      <div className="apb-drawer-badge">
        <PanelRight size={14} aria-hidden="true" />
        <strong>{t('editor.drawer', { defaultValue: 'Drawer' })}</strong>
        <span>{container.id}</span>
        <span className="apb-drawer-badge-hint">
          {t('editor.drawerEditHint', {
            defaultValue: 'Not in the page flow: opens as a side panel ({{side}}, {{width}} px).',
            side,
            width: drawerWidthOf(container.drawerWidth)
          })}
        </span>
      </div>
      <DrawerBindingContext.Provider value={{ id: container.id, data: null }}>{children}</DrawerBindingContext.Provider>
    </div>
  );
};
