import axios from 'axios';
import i18next from 'i18next';
import { getBackendUrl } from '../../appbuilder/utils/backend';
import { RENDER_HEADER, apiUrl, requestJson, setRenderToken } from '../api/http';
import type { BrandProfile, ReportSettings } from '../model/types';

/**
 * The print route's runtime: redeeming the render ticket, the render session header on
 * every call, the page values the queries read, the ready / error signal the renderer waits for.
 */

export interface RenderContext {
  pageId: number;
  version?: number;
  displayVersion?: string;
  name?: string;
  language: string;
  timeZone?: string;
  generatedAt: string;
  parameters: Record<string, any>;
  values: Record<string, unknown>;
  brand?: BrandProfile | null;
  report?: Partial<ReportSettings>;
}

/** The ticket of a print URL (?rt=), or null: the route then runs in the reader's own session. */
export const renderTicketOf = (search: string): string | null => {
  const rt = new URLSearchParams(search).get('rt');
  return rt && /^[A-Za-z0-9._~+/=-]{8,4096}$/.test(rt) ? rt : null;
};

/** Is this browser location the print route in render mode? (App.js renders it without the sign-in shell.) */
export const isRenderLocation = (location: { pathname: string; search: string }): boolean =>
  /\/reports\/\d+\/print\/?$/.test(location.pathname) && renderTicketOf(location.search) !== null;

let installed = false;

/** From now on every call to Capisco carries the render session header - fetch and axios alike. */
export const installRenderHeader = (token: string): void => {
  setRenderToken(token);
  axios.defaults.headers.common[RENDER_HEADER] = token;
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const original = window.fetch.bind(window);
  const backend = getBackendUrl();
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const ours = url.startsWith('/api/') || url.startsWith(`${backend}/api/`) || url.startsWith(`${window.location.origin}`);
    if (!ours || !url.includes('/api/')) return original(input as any, init);
    const headers = new Headers(init?.headers || (typeof input === 'object' && 'headers' in (input as any) ? (input as Request).headers : undefined));
    headers.set(RENDER_HEADER, token);
    // never a bearer in the render session
    headers.delete('Authorization');
    return original(input as any, { ...init, headers });
  };
};

/** Redeems the one-time ticket: POST /api/reports/render/session with X-Capisco-Render-Ticket. */
export const redeemTicket = async (ticket: string): Promise<{ token: string; expiresAt?: string; context: RenderContext }> => {
  const response = await fetch(apiUrl('/api/reports/render/session'), {
    method: 'POST',
    headers: { 'X-Capisco-Render-Ticket': ticket },
    credentials: 'omit'
  });
  if (!response.ok) {
    let code = `http.${response.status}`;
    try { code = (await response.json())?.error || code; } catch { /* not JSON */ }
    throw new Error(code);
  }
  return response.json();
};

/** The UI texts in the report's language, through the render session (no sign-in shell in render mode). */
export const loadRenderTranslations = async (language: string): Promise<void> => {
  const lang = (language || 'en').split('-')[0].toLowerCase();
  try {
    const bundles = await requestJson<Record<string, Record<string, string>>>('GET', `/api/translations/${lang}?authenticated=true`);
    const flat: Record<string, string> = {};
    Object.values(bundles || {}).forEach(ns => { if (ns && typeof ns === 'object') Object.assign(flat, ns); });
    i18next.addResourceBundle(lang, 'translation', flat, true, true);
  } catch {
    // the defaults in the code stand in; a report without translated chrome is still a report
  }
  await i18next.changeLanguage(lang);
};

/** Page values for the queries: report.<name> etc. ({{report.*}} in texts, ${report.*} in statements). */
export const applyReportValues = (values: Record<string, unknown>, parameters: Record<string, any>, extra: Record<string, unknown> = {}): void => {
  const w = window as any;
  w.appBuilderReportValues = { ...values };
  w.appBuilderReport = { ...parameters, ...extra };
  document.dispatchEvent(new CustomEvent('page-param-changed'));
};

export const clearReportValues = (): void => {
  const w = window as any;
  delete w.appBuilderReportValues;
  delete w.appBuilderReport;
};

/** Tells the server and then the renderer: done (or failed). */
export const signalDone = async (state: { pages: number } | { error: string }): Promise<void> => {
  const error = 'error' in state ? state.error : undefined;
  try {
    await requestJson('POST', '/api/reports/render/status', error ? { state: 'error', message: error } : { state: 'ready', pages: (state as any).pages });
  } catch {
    // the renderer still gets its signal; the server times out on its side
  }
  (window as any).__CAPISCO_REPORT__ = error ? { ready: true, error } : { ready: true };
  document.documentElement.dataset.reportReady = 'true';
};
