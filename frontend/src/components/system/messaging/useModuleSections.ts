import { useCallback, useEffect, useState } from 'react';
import type { ActionOutcome, ModuleSection, SectionRow } from './moduleSectionModel';
import { screenOrigin } from './moduleSectionModel';
import { useMessagingApi } from './useMessagingApi';

/** The module screens of one audience: {@code admin} for administrators, {@code self} for the signed-in user. */
export function useModuleSections(audience: 'admin' | 'self') {
  const api = useMessagingApi();
  const [sections, setSections] = useState<ModuleSection[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api(`/module-sections?audience=${audience}`)
      .then((list: ModuleSection[]) => { if (live) setSections(list || []); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [api, audience]);
  return { sections, error };
}

/** Rows and calls of one section; every write reloads the rows. */
export function useSectionRecords(sectionId: string) {
  const api = useMessagingApi();
  const [rows, setRows] = useState<SectionRow[]>([]);
  const [error, setError] = useState('');
  const base = `/module-sections/${encodeURIComponent(sectionId)}`;

  const load = useCallback(async () => {
    try {
      setRows(await api(`${base}/rows`) || []);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, base]);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(async (id: string | null, values: Record<string, string>) => {
    await api(id ? `${base}/records/${encodeURIComponent(id)}` : `${base}/records`,
      { method: id ? 'PUT' : 'POST', body: JSON.stringify({ values }) });
    await load();
  }, [api, base, load]);

  const remove = useCallback(async (id: string) => {
    await api(`${base}/records/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  }, [api, base, load]);

  const run = useCallback(async (action: string, recordId: string | null, input: Record<string, string>) => {
    const outcome: ActionOutcome = await api(`${base}/actions/${encodeURIComponent(action)}`, {
      method: 'POST', body: JSON.stringify({ recordId, input, origin: screenOrigin() })
    });
    await load();
    return outcome;
  }, [api, base, load]);

  return { rows, error, load, save, remove, run };
}
