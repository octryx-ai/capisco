import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FolderTree } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useWorkspaces from '../../hooks/useWorkspaces';
import { Loading, PageHeader } from '../ui/Layout';
import { CxEmpty } from '../ui/CxTable';
import { objectApi } from './objectApi';
import { FacetTree } from './FacetTree';
import { ObjectResultsTable } from './ObjectResultsTable';
import { TypeIcon } from './TypeIcon';
import { typeRows } from './treeOrder';
import { conceptParams, parseConcepts } from './conceptFilters';
import type { Facet, SearchHit, TypeInfo } from './objectTypes';
import './objects.css';
import './objectSearch.css';

const DEBOUNCE_MS = 300;

/** Finds objects by title or key, narrowed by type (super types include subtypes) and taxonomy facets. Address: /objects. */
const ObjectSearchPage: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const [params, setParams] = useSearchParams();
  const explicit = params.get('workspace');
  const workspace = explicit || active?.key || null;
  const [term, setTerm] = useState(params.get('q') || '');
  const type = params.get('type') || '';
  const concepts = useMemo(() => parseConcepts(params.getAll('concept')), [params]);
  const [types, setTypes] = useState<TypeInfo[] | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [facets, setFacets] = useState<Facet[]>([]);
  const [failed, setFailed] = useState(false);
  const backend = getBackendUrl();
  const api = useMemo(() => objectApi(backend, getApiHeaders()), [backend]);

  useEffect(() => {
    api.types(workspace).then(setTypes).catch(() => setTypes([]));
  }, [api, workspace]);

  const update = (patch: { q?: string; type?: string; concepts?: Record<string, string> }) => {
    const next = new URLSearchParams();
    if (explicit) next.set('workspace', explicit);
    const q = patch.q ?? term;
    if (q.trim()) next.set('q', q.trim());
    const nextType = patch.type ?? type;
    if (nextType) next.set('type', nextType);
    conceptParams(patch.concepts ?? concepts).forEach(c => next.append('concept', c));
    setParams(next, { replace: true });
  };

  const filterKey = `${term}|${type}|${conceptParams(concepts).join(',')}`;
  useEffect(() => {
    const q = term.trim();
    const list = conceptParams(concepts);
    const timer = window.setTimeout(() => {
      if (q !== (params.get('q') || '')) update({ q });
      api.facets(workspace, q, type || undefined, list).then(setFacets).catch(() => setFacets([]));
      if (q.length < 2 && !type && list.length === 0) {
        setHits(null);
        return;
      }
      api.search(workspace, q, type || undefined, list)
        .then(found => { setHits(found); setFailed(false); })
        .catch(() => { setHits([]); setFailed(true); });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [api, workspace, filterKey]);

  return (
    <div className="obj-page">
      <PageHeader title={t('objects.searchTitle', { defaultValue: 'Objects' })} count={hits ? hits.length : undefined}
        search={{ value: term, onChange: setTerm, placeholder: t('objects.searchPlaceholder', { defaultValue: 'Name or key' }),
          ariaLabel: t('objects.searchLabel', { defaultValue: 'Search by name or key' }) }}>
        <Link className="cx-btn" to={`/taxonomies${explicit ? `?workspace=${encodeURIComponent(explicit)}` : ''}`}>
          <FolderTree className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('objects.taxonomies', { defaultValue: 'Taxonomies' })}
        </Link>
      </PageHeader>
      {types === null ? <Loading /> : types.length === 0 ? (
        <CxEmpty>{t('objects.noTypes', { defaultValue: 'No object types published for you yet' })}</CxEmpty>
      ) : (
        <div className="obj-search-layout">
          <aside className="obj-filters" aria-label={t('objects.filters', { defaultValue: 'Filters' })}>
            <section className="obj-facet" aria-label={t('objects.typeFilter', { defaultValue: 'Object type' })}>
              <h3 className="obj-facet__title">{t('objects.typeFilter', { defaultValue: 'Object type' })}</h3>
              <ul>
                <li>
                  <button type="button" className={`obj-facet__node${!type ? ' is-selected' : ''}`} onClick={() => update({ type: '' })}>
                    <span className="obj-facet__label">{t('objects.allTypes', { defaultValue: 'All types' })}</span>
                  </button>
                </li>
                {typeRows(types).map(({ type: item, depth }) => (
                  <li key={item.key}>
                    <button type="button" className={`obj-facet__node${type === item.key ? ' is-selected' : ''}`}
                      style={{ paddingLeft: `${0.375 + depth * 0.875}rem` }} onClick={() => update({ type: item.key })}>
                      <TypeIcon icon={item.icon} size={14} />
                      <span className="obj-facet__label">{item.plural}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {facets.map(f => (
              <FacetTree key={f.taxonomy} facet={f} selected={concepts[f.taxonomy] || null}
                onSelect={code => update({ concepts: { ...concepts, [f.taxonomy]: code || '' } })} />
            ))}
          </aside>
          <main className="obj-results-area">
            {failed && <p className="obj-error" role="alert">{t('objects.searchFailed', { defaultValue: 'The search failed.' })}</p>}
            {hits === null && (
              <div className="obj-typegrid">
                {types.filter(x => !x.parent).map(x => (
                  <button key={x.key} type="button" className="obj-typecard" onClick={() => update({ type: x.key })}>
                    <TypeIcon icon={x.icon} size={20} />
                    <span>{x.plural}</span>
                  </button>
                ))}
              </div>
            )}
            {hits && hits.length === 0 && !failed && <CxEmpty>{t('objects.noHits', { defaultValue: 'Nothing found' })}</CxEmpty>}
            {hits && hits.length > 0 && <ObjectResultsTable hits={hits} workspace={explicit} />}
          </main>
        </div>
      )}
    </div>
  );
};

export default ObjectSearchPage;
