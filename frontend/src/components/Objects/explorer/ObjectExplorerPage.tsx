import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ExternalLink, Plus, RotateCcw } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import useWorkspaces from '../../../hooks/useWorkspaces';
import { Button, EmptyState, Loading, PageHeader } from '../../ui';
import { ObjectGraphCanvas } from '../graph/ObjectGraphCanvas';
import { objectApi } from '../objectApi';
import { objectPath } from '../objectLinks';
import { TypeIcon } from '../TypeIcon';
import { ObjectValue } from '../ObjectValue';
import { ExplorerGraph, cards, expand, fromView, nodeId } from './explorerGraph';
import type { ObjectView } from '../objectTypes';
import '../objects.css';
import './objectExplorer.css';

const LIMITS = [5, 10, 25, 50];

/** Explores the objects around one object, one relation step at a time; a double click opens an object's page. */
const ObjectExplorerPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { type = '', id = '' } = useParams();
  const [params] = useSearchParams();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const explicit = params.get('workspace');
  const workspace = explicit || active?.key || null;
  const backend = getBackendUrl();
  const api = useMemo(() => objectApi(backend, getApiHeaders()), [backend]);
  const [graph, setGraph] = useState<ExplorerGraph>({ nodes: [], edges: [] });
  const [views, setViews] = useState<Record<string, ObjectView>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(10);
  const [problem, setProblem] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (typeKey: string, objectId: string) => {
    const view = await api.object(workspace, typeKey, objectId);
    setViews(current => ({ ...current, [nodeId(typeKey, objectId)]: view, [nodeId(view.type.key, view.id)]: view }));
    return view;
  }, [api, workspace]);

  const start = useCallback(() => {
    setProblem(false);
    load(type, id).then(view => {
      setGraph({ nodes: [fromView(view)], edges: [] });
      setSelected(nodeId(view.type.key, view.id));
    }).catch(() => setProblem(true));
  }, [load, type, id]);
  useEffect(start, [start]);

  const current = graph.nodes.find(n => n.id === selected) || null;
  const view = current ? views[current.id] : null;
  useEffect(() => {
    if (current && !views[current.id]) load(current.type.key, current.objectId).catch(() => undefined);
  }, [current, views, load]);

  const step = (relation: string, direction: string) => {
    if (!current) return;
    setBusy(true);
    api.related(workspace, current.type.key, current.objectId, relation, direction, limit)
      .then(found => setGraph(g => expand(g, current.id, found, limit)))
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };
  const open = (node: string) => {
    const n = graph.nodes.find(x => x.id === node);
    if (n) navigate(objectPath(n.type.key, n.objectId, explicit, n.type.page));
  };
  const query = explicit ? `?workspace=${encodeURIComponent(explicit)}` : '';

  if (problem) {
    return <div className="obj-page"><EmptyState title={t('objects.notFound', { defaultValue: 'This object does not exist or is not visible to you.' })} /></div>;
  }
  return (
    <div className="obj-page">
      <PageHeader title={t('objects.explorer', { defaultValue: 'Explore' })} meta={graph.nodes[0]?.title}
        filters={
          <label className="obj-limit">
            {t('objects.stepLimit', { defaultValue: 'Per step' })}
            <select value={limit} onChange={e => setLimit(Number(e.target.value))}>
              {LIMITS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        }>
        <Link className="btn-ghost btn-sm" to={`/objects/${encodeURIComponent(type)}/${encodeURIComponent(id)}${query}`}>
          <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('objects.backToObject', { defaultValue: 'Object page' })}
        </Link>
        <Button size="sm" kind="ghost" onClick={start}>
          <RotateCcw className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('objects.reset', { defaultValue: 'Reset' })}
        </Button>
      </PageHeader>
      <div className="obj-explorer">
        <ObjectGraphCanvas nodes={cards(graph)} edges={graph.edges} selected={selected} onSelect={setSelected} onOpen={open}
          label={t('objects.explorerLabel', { defaultValue: 'Objects and their relations' })} />
        <aside className="obj-card obj-explorer__side" aria-label={t('objects.selected', { defaultValue: 'Selected object' })}>
          {!current ? <p className="obj-muted">{t('objects.pickNode', { defaultValue: 'Select an object.' })}</p> : (
            <>
              <div className="obj-explorer__head">
                <TypeIcon icon={current.type.icon} size={18} />
                <div>
                  <div className="obj-muted">{current.type.name}</div>
                  <strong>{current.title}</strong>
                </div>
                <Button size="sm" kind="default" className="obj-push" onClick={() => open(current.id)}>
                  <ExternalLink className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  {t('objects.open', { defaultValue: 'Open' })}
                </Button>
              </div>
              {!view ? <Loading inline /> : (
                <>
                  <dl className="obj-properties obj-properties--narrow">
                    {view.properties.slice(0, 6).map(p => (
                      <div key={p.column}><dt>{p.label}</dt><dd><ObjectValue value={p.value} kind={p.kind} concept={p.concept} /></dd></div>
                    ))}
                  </dl>
                  <h3 className="obj-day__label">{t('objects.relations', { defaultValue: 'Relations' })}</h3>
                  <ul className="obj-steps">
                    {view.relations.map(r => (
                      <li key={`${r.relation}:${r.direction}`}>
                        <TypeIcon icon={r.type.icon} size={14} />
                        <span className="obj-facet__label">{r.name}</span>
                        <span className="obj-count">{r.unavailable ? '–' : r.total}</span>
                        <button type="button" className="btn-ghost btn-sm" disabled={busy || r.unavailable || r.total === 0}
                          aria-label={t('objects.expand', { defaultValue: 'Expand {{relation}}', relation: r.name })}
                          onClick={() => step(r.relation, r.direction)}>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
};

export default ObjectExplorerPage;
