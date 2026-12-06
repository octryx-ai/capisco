import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyModel, normalizeModel } from './ontologyDraft';
import { errorsOf } from './ontologyApi';
import type { OntologyApi } from './ontologyApi';
import type { DetectionJob, ElementKind, OntologyModel, OntologyOverview, SuggestionStatus } from './ontologyTypes';

const POLL_MS = 1500;

/** State of the ontology editor for one workspace (or Global): the draft or published model, detection, versions. */
export const useOntologyEditor = (api: OntologyApi, workspace: string | null, failed: string) => {
  const [overview, setOverview] = useState<OntologyOverview | null>(null);
  const [model, setModel] = useState<OntologyModel>(emptyModel());
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<DetectionJob | null>(null);
  const modelRef = useRef(model);
  modelRef.current = model;

  const load = useCallback(async () => {
    if (!workspace) return;
    const next = await api.overview(workspace);
    setOverview(next);
    setModel(normalizeModel(next.draft?.model ?? next.published));
    setDirty(false);
  }, [api, workspace]);

  useEffect(() => {
    setErrors([]);
    setJob(null);
    load().catch(error => setErrors(errorsOf(error, failed)));
    if (workspace) api.latestDetection(workspace).then(setJob).catch(() => setJob(null));
  }, [load, failed, api, workspace]);

  /** Runs a server call; a pending edit is saved first so no decision overwrites it. */
  const run = useCallback(
    async (call: () => Promise<unknown>, reload = true) => {
      if (!workspace) return false;
      setBusy(true);
      setErrors([]);
      try {
        if (dirty) await api.saveDraft(workspace, modelRef.current);
        await call();
        if (reload) await load();
        return true;
      } catch (error) {
        setErrors(errorsOf(error, failed));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [api, workspace, dirty, load, failed]
  );

  const edit = useCallback((next: OntologyModel) => {
    setModel(next);
    setDirty(true);
  }, []);

  const ws = workspace || '';
  const save = () => run(() => Promise.resolve());
  const decide = (kind: ElementKind, key: string, decision: SuggestionStatus) => run(() => api.decide(ws, kind, [key], decision));
  const decideAll = (kind: ElementKind, keys: string[], decision: SuggestionStatus) =>
    keys.length ? run(() => api.decide(ws, kind, keys, decision)) : Promise.resolve(false);
  const publish = () => run(() => api.publish(ws));
  const discard = () => run(() => api.discardDraft(ws));
  const activate = (n: number) => run(() => api.activate(ws, n));
  const detect = (dataSourceId: number) => run(async () => setJob(await api.detect(ws, dataSourceId)), false);
  const cancel = () => (job ? run(() => api.cancel(job.id), false) : Promise.resolve(false));

  // While a detection runs its state is polled; when it ends the draft is reloaded with the new suggestions.
  useEffect(() => {
    if (!job || job.state !== 'RUNNING') return undefined;
    const timer = window.setTimeout(async () => {
      try {
        const next = await api.detection(job.id);
        setJob(next);
        if (next.state !== 'RUNNING') await load();
      } catch (error) {
        setErrors(errorsOf(error, failed));
      }
    }, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [api, job, load, failed]);

  return { workspace: ws, api, overview, model, dirty, errors, busy, job, edit, save, decide, decideAll, publish, discard, activate, detect, cancel, reload: load };
};

export type OntologyEditor = ReturnType<typeof useOntologyEditor>;
