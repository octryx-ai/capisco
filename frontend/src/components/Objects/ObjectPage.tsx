import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Share2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useWorkspaces from '../../hooks/useWorkspaces';
import { Loading } from '../ui';
import { objectApi } from './objectApi';
import { ObjectActions } from './ObjectActions';
import { ObjectFieldsPanel } from './ObjectFieldsPanel';
import { ObjectTargetsPanel } from '../ServiceTargets/ObjectTargetsPanel';
import { serviceTargetsApi } from '../ServiceTargets/serviceTargetsApi';
import { ObjectRelations } from './ObjectRelations';
import { ObjectTimeline } from './ObjectTimeline';
import { ObjectValue } from './ObjectValue';
import { ConceptBreadcrumbs } from './ConceptBreadcrumbs';
import { TypeIcon } from './TypeIcon';
import type { ObjectView } from './objectTypes';
import './objects.css';

const MORE_LIMIT = 100;

/** The generic object page (Object 360): header, concepts, properties, service targets, record fields, related objects, timeline and actions. */
const ObjectPage: React.FC = () => {
  const { t } = useTranslation();
  const { type = '', id = '' } = useParams();
  const [params] = useSearchParams();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const explicit = params.get('workspace');
  const workspace = explicit || active?.key || null;
  const [view, setView] = useState<ObjectView | null>(null);
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const backend = getBackendUrl();
  const api = useMemo(() => objectApi(backend, getApiHeaders()), [backend]);
  const targets = useMemo(() => serviceTargetsApi(backend, getApiHeaders()), [backend]);

  useEffect(() => {
    let cancelled = false;
    setView(null);
    setProblem(null);
    api.object(workspace, type, id)
      .then(found => !cancelled && setView(found))
      .catch(error => !cancelled && setProblem([403, 404].includes(error?.response?.status) ? 'missing' : 'failed'));
    return () => {
      cancelled = true;
    };
  }, [api, workspace, type, id]);

  const query = explicit ? `?workspace=${encodeURIComponent(explicit)}` : '';
  const back = (
    <Link to={`/objects${query}`} className="obj-back">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('objects.backToSearch', { defaultValue: 'Objects' })}
    </Link>
  );
  if (problem) {
    return (
      <div className="obj-page">
        {back}
        <p className="obj-error" role="alert">
          {problem === 'missing'
            ? t('objects.notFound', { defaultValue: 'This object does not exist or is not visible to you.' })
            : t('objects.loadFailed', { defaultValue: 'The object could not be loaded.' })}
        </p>
      </div>
    );
  }
  if (!view) return <div className="obj-page"><Loading /></div>;
  return (
    <div className="obj-page">
      <div className="obj-topbar">
        {back}
        <div className="obj-topbar__right">
          <ObjectActions api={api} workspace={workspace} type={view.type.key} id={view.id} actions={view.actions || []} />
          <Link className="btn-secondary btn-sm" to={`/objects/explore/${encodeURIComponent(view.type.key)}/${encodeURIComponent(view.id)}${query}`}>
            <Share2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('objects.explore', { defaultValue: 'Explore' })}
          </Link>
        </div>
      </div>
      <header className="obj-header">
        <span className="obj-header__icon" aria-hidden="true">
          <TypeIcon icon={view.type.icon} size={26} color="#2f5ba8" />
        </span>
        <div className="obj-header__text">
          <p className="obj-muted">
            {(view.lineage?.length ? view.lineage : [view.type]).map(l => l.name).join(' · ')}
          </p>
          <h1 className="obj-title">{view.title || view.id}</h1>
          <ConceptBreadcrumbs concepts={view.concepts || []} workspace={explicit} />
        </div>
      </header>
      <div className={view.timeline.length ? 'obj-columns' : 'obj-columns obj-columns--single'}>
        <div className="obj-main">
          <section className="obj-card" aria-label={t('objects.properties', { defaultValue: 'Properties' })}>
            <dl className="obj-properties">
              {view.properties.map(p => (
                <div key={p.column}>
                  <dt>{p.label}</dt>
                  <dd>
                    <ObjectValue value={p.value} kind={p.kind} concept={p.concept} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <ObjectTargetsPanel api={targets} workspace={workspace} type={view.type.key} id={view.id} />
          <ObjectFieldsPanel api={api} workspace={workspace} type={view.type.key} id={view.id} query={query} />
          <ObjectRelations relations={view.relations} workspace={explicit}
            onMore={relation => api.related(workspace, view.type.key, view.id, relation.relation, relation.direction, MORE_LIMIT)} />
        </div>
        {view.timeline.length > 0 && <ObjectTimeline entries={view.timeline} />}
      </div>
    </div>
  );
};

export default ObjectPage;
