import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FolderTree } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import useWorkspaces from '../../../hooks/useWorkspaces';
import { Loading, PageHeader } from '../../ui/Layout';
import { CxEmpty } from '../../ui/CxTable';
import { objectApi } from '../objectApi';
import { FacetTree } from '../FacetTree';
import { ObjectResultsTable } from '../ObjectResultsTable';
import type { Facet, SearchHit, TaxonomyInfo } from '../objectTypes';
import '../objects.css';
import '../objectSearch.css';

/** Browses a taxonomy: its concept tree with object counts, and the objects in the chosen concept or below it. */
const TaxonomyBrowserPage: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const [params, setParams] = useSearchParams();
  const explicit = params.get('workspace');
  const workspace = explicit || active?.key || null;
  const backend = getBackendUrl();
  const api = useMemo(() => objectApi(backend, getApiHeaders()), [backend]);
  const [taxonomies, setTaxonomies] = useState<TaxonomyInfo[] | null>(null);
  const [tree, setTree] = useState<Facet | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const selected = params.get('taxonomy') || taxonomies?.[0]?.key || null;
  const concept = params.get('concept');

  useEffect(() => {
    api.taxonomies(workspace).then(setTaxonomies).catch(() => setTaxonomies([]));
  }, [api, workspace]);
  useEffect(() => {
    setTree(null);
    if (selected) api.taxonomy(workspace, selected).then(setTree).catch(() => setTree(null));
  }, [api, workspace, selected]);
  useEffect(() => {
    setHits(null);
    if (selected && concept) api.search(workspace, '', undefined, [`${selected}:${concept}`]).then(setHits).catch(() => setHits([]));
  }, [api, workspace, selected, concept]);

  const go = (taxonomy: string, code: string | null) => {
    const next = new URLSearchParams();
    if (explicit) next.set('workspace', explicit);
    next.set('taxonomy', taxonomy);
    if (code) next.set('concept', code);
    setParams(next, { replace: true });
  };
  const conceptLabel = tree?.nodes.find(n => n.code === concept)?.label;

  return (
    <div className="obj-page">
      <PageHeader title={t('objects.taxonomyBrowser', { defaultValue: 'Taxonomies' })} meta={conceptLabel} count={hits?.length} />
      {taxonomies === null ? <Loading /> : taxonomies.length === 0 ? (
        <CxEmpty>{t('objects.noTaxonomies', { defaultValue: 'No taxonomies published' })}</CxEmpty>
      ) : (
        <div className="obj-browser">
          <nav className="obj-facet" aria-label={t('objects.taxonomyBrowser', { defaultValue: 'Taxonomies' })}>
            <ul>
              {taxonomies.map(x => (
                <li key={x.key}>
                  <button type="button" className={`obj-facet__node${x.key === selected ? ' is-selected' : ''}`} onClick={() => go(x.key, null)}>
                    <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="obj-facet__label">{x.name}</span>
                    <span className="obj-count">{x.concepts}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {tree ? <FacetTree facet={tree} selected={concept} onSelect={code => selected && go(selected, code)} /> : <Loading inline />}
          <main className="obj-results-area">
            {!concept && <CxEmpty>{t('objects.pickConcept', { defaultValue: 'Select a concept' })}</CxEmpty>}
            {concept && hits === null && <Loading inline />}
            {hits && hits.length === 0 && <CxEmpty>{t('objects.noHits', { defaultValue: 'Nothing found' })}</CxEmpty>}
            {hits && hits.length > 0 && <ObjectResultsTable hits={hits} workspace={explicit} />}
          </main>
        </div>
      )}
    </div>
  );
};

export default TaxonomyBrowserPage;
