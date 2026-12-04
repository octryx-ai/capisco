import { createContext, useContext } from 'react';

/**
 * Drawer containers (presentation 'drawer') are shown as a side panel, opened and closed by id via the DOM events
 * 'appbuilder-open-drawer' / 'appbuilder-close-drawer' with detail { target, data }.
 * Opening requires a target; closing without one closes every drawer.
 */
export const OPEN_DRAWER_EVENT = 'appbuilder-open-drawer';
export const CLOSE_DRAWER_EVENT = 'appbuilder-close-drawer';

export interface DrawerState {
  /** Id of the drawer container. */
  id: string;
  /** detail.data of the event that opened it ({{drawer.<field>}}); null when none. */
  data: Record<string, any> | null;
}

/** The drawer a widget sits in (null outside drawers). */
export const DrawerBindingContext = createContext<DrawerState | null>(null);

export const useDrawer = (): DrawerState | null => useContext(DrawerBindingContext);

export const openDrawer = (target: string, data?: Record<string, any> | null): void => {
  if (typeof document === 'undefined' || !target) return;
  document.dispatchEvent(new CustomEvent(OPEN_DRAWER_EVENT, {
    detail: data && typeof data === 'object' ? { target, data } : { target }
  }));
};

export const closeDrawer = (target?: string | null): void => {
  if (typeof document === 'undefined') return;
  document.dispatchEvent(new CustomEvent(CLOSE_DRAWER_EVENT, { detail: { target: target || undefined } }));
};

export const DEFAULT_DRAWER_WIDTH = 520;

/** drawerWidth ('520', '640px', 640) as pixels; default 520, bounded 280..1600. */
export const drawerWidthOf = (value: unknown): number => {
  const n = Number(String(value ?? '').trim().replace(/px$/i, ''));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_DRAWER_WIDTH;
  return Math.round(Math.min(1600, Math.max(280, n)));
};
