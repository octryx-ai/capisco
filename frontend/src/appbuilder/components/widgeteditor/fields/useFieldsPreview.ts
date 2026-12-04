import { useEffect, useMemo, useRef, useState } from 'react';
import type { DatasetFields } from '../../../chartquery/types';
import { currentPageId, fetchDatasetFields, previewChart } from '../../../chartquery/api';
import { resolveChartValues } from '../../../chartquery/chartQueryBindings';
import type { BuilderState } from '../../chartbuilder/state';
import type { Built } from '../../chartbuilder/spec';
import { buildSpec } from '../../chartbuilder/spec';
import { SOFT_PROBLEMS } from '../../chartbuilder/texts';
import type { PreviewRun } from '../../chartbuilder/panes/Preview';

const PREVIEW_DEBOUNCE_MS = 450;

export interface FieldsPreview {
  fields: DatasetFields | null;
  fieldsLoading: boolean;
  fieldsError: string | null;
  built: Built;
  /** problems that keep the tile from being shown (missing metric, personal field as axis ...) */
  blocking: Built['problems'];
  /** the page values the description sends now (page filters, selection) */
  values: Record<string, unknown>;
  ready: boolean;
  run: PreviewRun;
  /** reload the field list (after an administrator changed the dataset's metrics) */
  reloadFields: () => void;
}

/**
 * The widget editor's "by fields" data path: dataset fields, the spec built from state, and a debounced live preview via
 * POST /chart/preview (last request wins). `enabled` false (SQL mode) stops the preview.
 */
export const useFieldsPreview = (state: BuilderState, enabled: boolean): FieldsPreview => {
  const [fields, setFields] = useState<DatasetFields | null>(null);
  const [fieldsState, setFieldsState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<PreviewRun>({ status: 'idle' });

  useEffect(() => {
    if (!state.datasetId || !enabled) { setFields(null); return; }
    const abort = new AbortController();
    setFieldsState({ loading: true, error: null });
    fetchDatasetFields(state.datasetId, currentPageId(), abort.signal)
      .then(f => { setFields(f); setFieldsState({ loading: false, error: null }); })
      .catch(e => { if (!abort.signal.aborted) { setFields(null); setFieldsState({ loading: false, error: e instanceof Error ? e.message : String(e) }); } });
    return () => abort.abort();
  }, [state.datasetId, version, enabled]);

  const built = useMemo(() => buildSpec(state, fields), [state, fields]);
  const blocking = built.problems.filter(p => !SOFT_PROBLEMS.includes(p.code));
  const values = resolveChartValues(built.params, (window as any).capiscoSelectedRow);
  const ready = enabled && !!fields && fields.chartable && blocking.length === 0;
  const key = JSON.stringify([state.datasetId, built.spec, values]);

  const seq = useRef(0);
  useEffect(() => {
    if (!ready) { setRun({ status: 'idle' }); return; }
    const mine = ++seq.current;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      const started = performance.now();
      setRun(prev => ({ ...prev, status: 'loading' }));
      previewChart({ datasetId: Number(state.datasetId), chart: built.spec, values, pageId: currentPageId() }, abort.signal)
        .then(result => { if (mine === seq.current) setRun({ status: 'done', result, roundTripMs: Math.round(performance.now() - started) }); })
        .catch(e => { if (mine === seq.current && !abort.signal.aborted) setRun({ status: 'error', error: e instanceof Error ? e.message : String(e) }); });
    }, PREVIEW_DEBOUNCE_MS);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [key, ready]);

  return {
    fields, fieldsLoading: fieldsState.loading, fieldsError: fieldsState.error, built, blocking, values, ready, run,
    reloadFields: () => setVersion(v => v + 1)
  };
};
