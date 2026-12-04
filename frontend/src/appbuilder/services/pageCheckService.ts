import { getBackendUrl, getAuthHeaders } from '../utils/backend';
import {
  collectQueries,
  checkInSequence,
  type QueryResult,
  type FoundQuery
} from '../utils/pageCheck';
import { menuLeadsTo, type PageInfo, type Environment } from '../utils/pageCheckStatic';

/**
 * "Check page" sends every query singly to /api/appbuilder/v2/pages/{id}/check/query, which enforces VIEW, labels the
 * run for query monitoring and interprets the database message. Single requests let the report grow row by row and stay
 * cancellable.
 */

/** Time limit per query. */
const TIMEOUT_MS = 20000;

export interface Revision {
  /** Which layout was checked - shown in the head of the report. */
  label: 'editor' | 'draft' | 'published';
  layout: unknown;
}

/**
 * Fetches a layout from the server: `published` is what viewers see and `draftText` the last saved draft. The editor
 * instead checks what is on screen, unsaved changes included.
 */
export const fetchLayout = async (
  pageId: string | number,
  published: boolean
): Promise<unknown> => {
  const response = await fetch(
    `${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/layout${published ? '?published=true' : ''}`,
    { headers: getAuthHeaders(), credentials: 'include' }
  );
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  try {
    return JSON.parse(payload?.layoutJson ?? '{}');
  } catch {
    // An unreadable layout is a finding in itself - but not one this stage
    // can interpret. Pass on an empty one; the run then reports "0 queries".
    return {};
  }
};

/**
 * A GET that returns nothing instead of failing, because every piece of the static check's environment is optional. A
 * missing piece only silences the rule that needs it.
 */
const fetchQuietly = async <T>(path: string, signal?: AbortSignal): Promise<T | null> => {
  try {
    const response = await fetch(`${getBackendUrl()}${path}`, {
      headers: getAuthHeaders(),
      credentials: 'include',
      signal
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
};

/** All paths of a menu tree, however deep they hang. */
const menuPaths = (node: any[] | null | undefined, into: string[]): void => {
  for (const entry of node ?? []) {
    if (entry?.path) into.push(String(entry.path));
    menuPaths(entry?.children, into);
  }
};

/**
 * The design the App Builder works with. Also hard-wired in AppBuilderPages.js;
 * so far there is exactly one.
 */
const DESIGN = '1';

/**
 * Finds pages linking to this one (pageId numbers, button navigateTo, /appbuilder/<id>/view paths), asked only when no
 * menu leads here and stopping at the first match. The escaped quote in the pattern matches JSON stored inside a JSON
 * field; mirrored in PageCheckService.java.
 */
const LINK_IN_LAYOUT = /\\?"(?:pageId|navigateTo)\\?"\s*:\s*\\?"?(\d+)|\/appbuilder\/(\d+)\/view/g;

const findLinkingPages = async (
  pageId: string | number,
  others: PageInfo[],
  signal?: AbortSignal
): Promise<number[]> => {
  const match: number[] = [];
  for (const page of others) {
    if (signal?.aborted) break;
    if (String(page.id) === String(pageId)) continue;
    const payload = await fetchQuietly<{ layoutJson?: string }>(
      `/api/appbuilder/v2/pages/${page.id}/layout`, signal);
    const raw = payload?.layoutJson;
    if (!raw) continue;
    LINK_IN_LAYOUT.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = LINK_IN_LAYOUT.exec(raw)) !== null) {
      if ((m[1] ?? m[2]) === String(pageId)) {
        match.push(Number(page.id));
        break;
      }
    }
    if (match.length > 0) break;
  }
  return match;
};

/**
 * Gathers what the static check needs from outside the layout. Every piece is optional (see fetchQuietly), so the
 * layout alone still runs most rules.
 */
export const fetchEnvironment = async (
  pageId: string | number,
  signal?: AbortSignal
): Promise<Environment> => {
  const environment: Environment = {};

  const pages = await fetchQuietly<any[]>(`/api/appbuilder/v2/design/${DESIGN}/pages`, signal);
  if (Array.isArray(pages)) {
    environment.pages = pages.map(s => ({
      id: Number(s.id),
      name: s.name,
      slug: s.slug,
      // A page without an active revision was never published - a link to it
      // leads the user nowhere.
      published: !!s.activeVersion
    }));
    environment.thisPage = environment.pages.find(s => String(s.id) === String(pageId));
  }

  const paths: string[] = [];
  const menu = await fetchQuietly<any[]>('/api/menu', signal);
  menuPaths(menu, paths);
  const apps = await fetchQuietly<any[]>('/api/applications/mine', signal);
  for (const app of apps ?? []) {
    if (app?.startPath) paths.push(String(app.startPath));
    menuPaths(app?.menu, paths);
  }
  if (menu || apps) environment.menuPaths = paths;

  const languages = await fetchQuietly<any[]>('/api/languages/active', signal);
  if (Array.isArray(languages) && languages.length > 0) {
    const active = languages.map(s => ({
      code: String(s.languageCode),
      name: s.languageName as string | undefined,
      isDefault: !!s.defaultLanguage
    }));
    const existing: Record<string, string[]> = {};
    let complete = true;
    for (const language of active) {
      const bundle = await fetchQuietly<Record<string, Record<string, string>>>(
        `/api/translations/${language.code}?authenticated=true`, signal);
      // The bundles arrive split by namespace. For the question "does this key
      // exist" every namespace counts - better to report one finding too few
      // than one that does not exist.
      if (!bundle) {
        // A language whose keys could not be fetched would mean: every key is
        // missing there. So say nothing at all.
        complete = false;
        break;
      }
      existing[language.code] = Object.values(bundle).flatMap(namespace => Object.keys(namespace ?? {}));
    }
    if (complete) {
      environment.languages = active;
      environment.translations = existing;
    }
  }

  if (environment.thisPage && environment.menuPaths && environment.pages) {
    // If the page is in the menu, the expensive link search is unnecessary.
    environment.linkedFrom = menuLeadsTo(environment.thisPage, environment.menuPaths)
      ? []
      : await findLinkingPages(pageId, environment.pages, signal);
  }

  return environment;
};

/**
 * Sends one query; the time limit aborts the waiting, not the query in the remote database (that is stopped by the
 * query path's own timeout). For the report a query nobody waits for is grey.
 */
const sendQuery = async (
  pageId: string | number,
  query: FoundQuery,
  sql: string,
  signal?: AbortSignal
): Promise<Omit<QueryResult, 'query' | 'sql'>> => {
  // Already cancelled: do not send it at all. The remaining queries of the run
  // then pass through without touching the database again.
  if (signal?.aborted) {
    return { outcome: 'grey', message: 'pageCheck.reason.cancelled' };
  }

  const timer = new AbortController();
  const alarm = setTimeout(() => timer.abort(), TIMEOUT_MS);
  const onAbort = () => timer.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const response = await fetch(
      `${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/check/query`,
      {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        signal: timer.signal,
        body: JSON.stringify({
          datasetId: query.datasetId,
          sql,
          // What the run is about, for the origin label in the query monitor.
          // The name is part of the contract with
          // /api/appbuilder/v2/pages/{id}/check/query and moves only together
          // with the server.
          label: query.label
        })
      }
    );

    if (response.status === 403) {
      return { outcome: 'grey', message: 'pageCheck.reason.notPermitted' };
    }
    if (!response.ok) {
      return { outcome: 'grey', message: `HTTP ${response.status}` };
    }

    const d = await response.json();
    // The response field names come from the backend and are read exactly as
    // they arrive. They and the names below are one contract: a rename here
    // holds only together with the server.
    const outcome = d?.outcome === 'GREEN' ? 'green' : d?.outcome === 'RED' ? 'red' : 'grey';
    return {
      outcome,
      durationMs: typeof d?.durationMs === 'number' ? d.durationMs : undefined,
      rows: typeof d?.rows === 'number' ? d.rows : undefined,
      // The database's unabridged message is the real information; the
      // interpreted version stands beside it when there is none.
      message: d?.databaseMessage || d?.message || undefined,
      messageKey: d?.messageKey || undefined,
      identifier: d?.identifier || undefined,
      sqlState: d?.sqlState || undefined,
      // The server returns the statement it REALLY sent, tenant filter
      // included - that belongs in the report.
      sqlServer: typeof d?.sql === 'string' && d.sql ? d.sql : undefined
    };
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      return {
        outcome: 'grey',
        message: signal?.aborted ? 'pageCheck.reason.cancelled' : 'pageCheck.reason.timeout'
      };
    }
    throw error;
  } finally {
    clearTimeout(alarm);
    signal?.removeEventListener('abort', onAbort);
  }
};

export interface Run {
  queries: FoundQuery[];
  results: QueryResult[];
}

/**
 * A complete check run over one layout.
 *
 * @param onResult called after every query so the display grows along
 */
export const runPageCheck = async (
  pageId: string | number,
  layout: unknown,
  onResult?: (result: QueryResult, index: number, total: number) => void,
  signal?: AbortSignal
): Promise<Run> => {
  const queries = collectQueries(layout);
  const results = await checkInSequence(
    queries,
    (query, sql) => sendQuery(pageId, query, sql, signal),
    (result, index) => onResult?.(result, index, queries.length)
  );
  return { queries, results };
};
