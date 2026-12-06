import { useCallback, useEffect, useRef, useState } from 'react';
import type { ObjectApi } from '../objectApi';
import type { ExplorerLayout, ExplorerStep, ObjectView, TypeInfo } from '../objectTypes';
import { ExplorerGraph, expand, fromView, nodeId, parseNodeId, room } from './explorerGraph';

type Positions = ExplorerLayout['positions'];

const SAVE_DELAY = 600;

const sameStep = (a: ExplorerStep, b: ExplorerStep) => a.from === b.from && a.relation === b.relation && a.direction === b.direction;

/**
 * The explorer around one object: the graph, its steps and card positions, saved per user on the server and replayed
 * through the runtime on the next visit. "Expand all" follows every relation of one object up to the card limit.
 */
export const useExplorerSession = (api: ObjectApi, workspace: string | null, type: string, id: string) => {
  const [graph, setGraph] = useState<ExplorerGraph>({ nodes: [], edges: [] });
  const [views, setViews] = useState<Record<string, ObjectView>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(10);
  const [problem, setProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capped, setCapped] = useState(false);
  const [saved, setSaved] = useState<Positions>({});
  const steps = useRef<ExplorerStep[]>([]);
  const positions = useRef<Positions>({});
  const ready = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const types = useRef<Record<string, TypeInfo>>({});

  const load = useCallback(async (typeKey: string, objectId: string) => {
    const view = await api.object(workspace, typeKey, objectId);
    setViews(current => ({ ...current, [nodeId(typeKey, objectId)]: view, [nodeId(view.type.key, view.id)]: view }));
    return view;
  }, [api, workspace]);

  /** One relation step on the graph within the card budget; null when it adds nothing or fails. */
  const apply = useCallback(async (g: ExplorerGraph, step: ExplorerStep, stepLimit: number) => {
    const space = room(g, stepLimit);
    if (space === 0 || !g.nodes.some(n => n.id === step.from)) return null;
    const { type: typeKey, objectId } = parseNodeId(step.from);
    try {
      const found = await api.related(workspace, typeKey, objectId, step.relation, step.direction, space);
      return expand(g, step.from, found, space, types.current);
    } catch {
      return null;
    }
  }, [api, workspace]);

  const persist = useCallback(() => {
    if (!ready.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api.saveLayout(workspace, type, id, { limit, steps: steps.current, positions: positions.current }).catch(() => undefined);
    }, SAVE_DELAY);
  }, [api, workspace, type, id, limit]);

  const start = useCallback(async (useSaved: boolean) => {
    ready.current = false;
    setProblem(false);
    setCapped(false);
    steps.current = [];
    positions.current = {};
    try {
      const known = await api.types(workspace).catch(() => []);
      types.current = Object.fromEntries((Array.isArray(known) ? known : []).map(info => [info.key, info]));
      const view = await load(type, id);
      let g: ExplorerGraph = { nodes: [fromView(view)], edges: [] };
      const layout = useSaved ? await api.layout(workspace, type, id).catch(() => null) : null;
      if (layout) {
        setLimit(layout.limit);
        for (const step of layout.steps) {
          const next = await apply(g, step, layout.limit);
          if (next) {
            g = next;
            steps.current.push(step);
          }
        }
        positions.current = layout.positions || {};
      }
      setSaved(positions.current);
      setGraph(g);
      setSelected(nodeId(view.type.key, view.id));
      ready.current = true;
    } catch {
      setProblem(true);
    }
  }, [api, apply, load, workspace, type, id]);

  useEffect(() => {
    start(true);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [start]);
  useEffect(persist, [limit]);

  const run = async (wanted: ExplorerStep[]) => {
    setBusy(true);
    let g = graph;
    let stopped = false;
    for (const step of wanted) {
      if (room(g, limit) === 0) {
        stopped = true;
        break;
      }
      const next = await apply(g, step, limit);
      if (next) {
        g = next;
        if (!steps.current.some(s => sameStep(s, step))) steps.current = [...steps.current, step];
      }
    }
    setCapped(stopped || room(g, limit) === 0);
    setGraph(g);
    setBusy(false);
    persist();
  };

  const step = (from: string, relation: string, direction: string) => run([{ from, relation, direction }]);

  /** Every relation of the object that has related objects, one step each, until the card limit. */
  const expandAll = (from: string) => {
    const view = views[from];
    if (!view) return Promise.resolve();
    return run(view.relations.filter(r => !r.unavailable && r.total > 0)
      .map(r => ({ from, relation: r.relation, direction: r.direction })));
  };

  /** Kept as state too, so a later layout run puts the known cards back where the user left them. */
  const moved = (next: Positions, dragged: boolean) => {
    positions.current = next;
    setSaved(next);
    if (dragged || steps.current.length > 0) persist();
  };

  const reset = async () => {
    if (timer.current) clearTimeout(timer.current);
    await api.forgetLayout(workspace, type, id).catch(() => undefined);
    setLimit(10);
    await start(false);
  };

  return { graph, views, selected, setSelected, limit, setLimit, problem, busy, capped, saved, load, step, expandAll, moved, reset };
};

export type ExplorerSession = ReturnType<typeof useExplorerSession>;
