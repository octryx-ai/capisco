import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLayout, fetchEnvironment, runPageCheck } from '../../services/pageCheckService';
import type { QueryResult } from '../../utils/pageCheck';
import { checkStatic, type Finding } from '../../utils/pageCheckStatic';
import { checkPagePrivacy, type PrivacyHint } from '../../../privacy/privacyApi';
import { resolveI18n } from '../../utils/textResolve';
import type { TFunc } from '../../../utils/translateFunction';

export type PageCheckRevision = 'editor' | 'draft' | 'published';

interface Options {
  pageId: string | number;
  revision: PageCheckRevision;
  /** The layout in the editor - unsaved, as the user sees it right now. */
  editorLayout?: () => unknown;
  t: TFunc;
  /** Receives the layout's own title once the layout is loaded; must be stable. */
  setPageName: (name: string) => void;
}

/**
 * Runs the page check: static findings at once, environment-aware findings and privacy hints later, then every stored query.
 * The run restarts when revision or page change; only the CURRENT run writes to the state.
 */
export const usePageCheckRun = ({ pageId, revision, editorLayout, t, setPageName }: Options) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<QueryResult[]>([]);
  /** Stage 1: what follows from the layout alone. */
  const [findings, setFindings] = useState<Finding[]>([]);
  /** Personal data: server-side, it needs the per-field decisions of the data management. */
  const [privacy, setPrivacy] = useState<PrivacyHint[]>([]);
  const [environmentRunning, setEnvironmentRunning] = useState(false);
  const [total, setTotal] = useState(0);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const runRef = useRef<AbortController | null>(null);

  /**
   * The editor's supply hangs on a ref: the caller passes a new arrow function on every render.
   * As a dependency the run would restart endlessly, touching the database every time.
   */
  const layoutSource = useRef(editorLayout);
  layoutSource.current = editorLayout;

  const start = useCallback(async () => {
    runRef.current?.abort();
    const controller = new AbortController();
    runRef.current = controller;
    setRunning(true);
    setError(null);
    setResults([]);
    setFindings([]);
    setTotal(0);
    setDurationMs(null);
    const startedAt = performance.now();
    try {
      const layout = revision === 'editor' && layoutSource.current
        ? layoutSource.current()
        : await fetchLayout(pageId, revision === 'published');

      const layoutTitle = (layout as any)?.settings?.title;
      if (typeof layoutTitle === 'string' && layoutTitle.trim()) {
        setPageName(resolveI18n(layoutTitle.trim(), t) || layoutTitle.trim());
      }

      // Stage 1 first: it needs to ask nobody and is there immediately.
      setFindings(checkStatic(layout));
      setPrivacy([]);
      void checkPagePrivacy(pageId, layout)
        .then(hints => { if (runRef.current === controller) setPrivacy(hints); })
        .catch(() => { /* no decisions readable - the hints stay away, the rest of the check is unaffected */ });
      // What lies outside the layout (pages, menu, languages) follows; the remaining rules do not wait for it.
      setEnvironmentRunning(true);
      void fetchEnvironment(pageId, controller.signal)
        .then(environment => {
          if (runRef.current !== controller) return;
          setFindings(checkStatic(layout, environment));
        })
        .finally(() => {
          if (runRef.current === controller) setEnvironmentRunning(false);
        });

      const { queries } = await runPageCheck(
        pageId,
        layout,
        (result, _index, count) => {
          // A superseded run still finishes its list and would otherwise mix its rows in among the new ones.
          if (runRef.current !== controller) return;
          setTotal(count);
          setResults(sofar => [...sofar, result]);
        },
        controller.signal
      );
      if (runRef.current !== controller) return;
      setTotal(queries.length);
      setDurationMs(Math.round(performance.now() - startedAt));
    } catch (e: any) {
      if (runRef.current !== controller) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (runRef.current === controller) setRunning(false);
    }
  }, [revision, pageId, t, setPageName]);

  useEffect(() => {
    void start();
    return () => runRef.current?.abort();
  }, [start]);

  const cancel = useCallback(() => runRef.current?.abort(), []);

  return { running, error, results, findings, privacy, environmentRunning, total, durationMs, start, cancel };
};
