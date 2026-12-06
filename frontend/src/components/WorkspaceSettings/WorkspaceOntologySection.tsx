import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Network, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ontologyApi } from '../DataManagement/Ontology/ontologyApi';
import type { OntologyOverview } from '../DataManagement/Ontology/ontologyTypes';
import { objectSearchLink, ontologyEditorLink } from './editorLinks';

/** The workspace's ontology in the Content tab: its state, the editor scoped to the workspace and its objects. */
const WorkspaceOntologySection: React.FC<{ workspaceKey: string }> = ({ workspaceKey }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [overview, setOverview] = useState<OntologyOverview | null>(null);
  const [failed, setFailed] = useState(false);
  // Once per workspace: auth callbacks may be new on every render.
  const api = useMemo(() => ontologyApi(getBackendUrl(), getApiHeaders()), [workspaceKey]);

  useEffect(() => {
    setFailed(false);
    api.overview(workspaceKey).then(setOverview).catch(() => setFailed(true));
  }, [api, workspaceKey]);

  const published = overview?.versions.find(v => v.state === 'PUBLISHED') || null;
  const draft = overview?.draft || null;

  return (
    <section className="wss-section" data-testid="content-ontology">
      <div className="wss-section-head">
        <h2>{t('workspaceSettings.content.ontology', { defaultValue: 'Ontology' })}</h2>
        <Link className="wsa-btn" to={ontologyEditorLink(workspaceKey)}>
          <Network size={14} aria-hidden="true" />
          {t('workspaceSettings.ontology.open', { defaultValue: 'Open editor' })}
        </Link>
      </div>
      <ul className="wss-list">
        {failed && <li className="wss-empty">{t('workspaceSettings.ontology.failed', { defaultValue: 'The ontology could not be loaded.' })}</li>}
        {overview && !published && !draft && (
          <li className="wss-empty">
            {t('workspaceSettings.ontology.none', {
              defaultValue: 'No ontology yet. Open the editor to detect one from a data source assigned to this workspace.'
            })}
          </li>
        )}
        {published && (
          <li>
            <Network size={13} aria-hidden="true" />
            <Link className="wss-grow" to={ontologyEditorLink(workspaceKey)}>
              {t('workspaceSettings.ontology.published', { defaultValue: 'Published v{{n}}', n: published.versionNumber })}
            </Link>
            <small className="wss-readonly">
              {t('workspaceSettings.ontology.counts', {
                defaultValue: '{{types}} types · {{relations}} relations · {{taxonomies}} taxonomies',
                types: published.acceptedTypes, relations: published.acceptedRelations, taxonomies: published.acceptedTaxonomies || 0
              })}
            </small>
          </li>
        )}
        {draft && (
          <li>
            <Network size={13} aria-hidden="true" />
            <Link className="wss-grow" to={ontologyEditorLink(workspaceKey)}>
              {t('workspaceSettings.ontology.draft', { defaultValue: 'Draft v{{n}} · {{open}} open', n: draft.versionNumber, open: draft.openSuggestions })}
            </Link>
            <small className="wss-readonly">
              {t('workspaceSettings.ontology.acceptedCounts', {
                defaultValue: 'accepted: {{types}} types · {{relations}} relations · {{taxonomies}} taxonomies',
                types: draft.acceptedTypes, relations: draft.acceptedRelations, taxonomies: draft.acceptedTaxonomies || 0
              })}
            </small>
          </li>
        )}
        {published && (
          <li>
            <Search size={13} aria-hidden="true" />
            <Link className="wss-grow" to={objectSearchLink(workspaceKey)}>
              {t('workspaceSettings.ontology.objects', { defaultValue: 'Objects of this workspace' })}
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
};

export default WorkspaceOntologySection;
