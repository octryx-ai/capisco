import { useCallback, useEffect, useRef, useState } from 'react';
import { filterParam, useTelemetryCall } from './telemetryApi';
import { stepFor, stepMillis } from './seriesModel';
import type { TimeWindow, Window } from './useTimeWindow';

/**
 * Loads the rows of a time chart for the current window: again when the window, its filters or the width change, and
 * on every live tick. The step follows the width unless the page query fixes one.
 */
export const useSeriesData = (queryName: string | undefined, tw: TimeWindow, width: number, extra: Record<string, string> = {}) => {
  const { call, ready, pageParams } = useTelemetryCall(queryName);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [win, setWin] = useState<Window>(() => tw.now());
  const [stepMs, setStepMs] = useState(60000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fixedStep = String(pageParams.step || '');
  const extraKey = JSON.stringify(extra);
  const bucketWidth = Math.round(width / 100) * 100;

  const load = useCallback(async () => {
    if (!ready) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const w = tw.now();
    const step = fixedStep || stepFor(w.from, w.to, bucketWidth || 600);
    setLoading(true);
    try {
      const answer = await call({ ...JSON.parse(extraKey), from: String(w.from), to: String(w.to), step,
        include: filterParam(tw.filters) }, 5000, controller.signal);
      if (controller.signal.aborted) return;
      setRows(answer.rows);
      setWin(w);
      setStepMs(stepMillis(step));
      setError(null);
    } catch (e: any) {
      if (!controller.signal.aborted) setError(e?.message || String(e));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [ready, call, tw.key, fixedStep, bucketWidth, extraKey]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!tw.liveMs) return undefined;
    const timer = window.setInterval(() => { if (document.visibilityState !== 'hidden') void load(); }, tw.liveMs);
    return () => window.clearInterval(timer);
  }, [tw.liveMs, load]);

  return { ready, rows, win, stepMs, loading, error, reload: load };
};

