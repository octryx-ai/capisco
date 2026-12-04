/**
 * Page windows: a link with {"openIn": "window"} shows its page in an iframe on /appbuilder/{id}/window over the current page.
 * The window has its own document and history, and links inside it stay inside it.
 */
import { BASE_PATH } from '../../basePath';

export const PAGE_WINDOW_EVENT = 'appbuilder-open-page-window';

const WINDOW_ROUTE = /^\/appbuilder\/\d+\/window\/?$/;

/** True for the page shown inside a page window. */
export function inPageWindow(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  const local = BASE_PATH && path.startsWith(BASE_PATH) ? path.slice(BASE_PATH.length) : path;
  return WINDOW_ROUTE.test(local);
}

/** Does this link open a window here? Inside a window every link stays in it. */
export function opensWindow(config: any): boolean {
  return !!config && typeof config === 'object' && config.openIn === 'window' && !inPageWindow();
}

export function openPageWindow(href: string, title?: string): void {
  window.dispatchEvent(new CustomEvent(PAGE_WINDOW_EVENT, { detail: { href, title: title || '' } }));
}

/** '/appbuilder/12/view?x=1' -> '/appbuilder/12/window?x=1' and back. */
export const windowPath = (href: string): string => href.replace(/^\/appbuilder\/(\d+)\/view/, '/appbuilder/$1/window');
export const viewPath = (href: string): string => href.replace(/^\/appbuilder\/(\d+)\/window/, '/appbuilder/$1/view');

/**
 * Click handler for a link element: opens the window when the link asks for it and lets the normal navigation run
 * otherwise. Returns true when it opened a window.
 */
export function followInWindow(config: any, href: string | null, title: string | undefined,
                               event?: { preventDefault: () => void; stopPropagation: () => void }): boolean {
  if (!href || !opensWindow(config)) return false;
  event?.preventDefault();
  event?.stopPropagation();
  openPageWindow(href, title);
  return true;
}
