import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileText, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { ContentKind, creatorLink, editorLink } from './editorLinks';
import WorkspaceOntologySection from './WorkspaceOntologySection';
import ServiceTargetPoliciesSection from '../ServiceTargets/ServiceTargetPoliciesSection';
import { fetchContent, Named, settingsError, WorkspaceContentData, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
}

interface SectionProps {
  title: string;
  kind: Exclude<ContentKind, 'page' | 'application'>;
  items: Named[];
  workspaceKey: string;
}

const NewLink: React.FC<{ to: string }> = ({ to }) => {
  const { t } = useTranslation();
  return (
    <Link className="wsa-btn" to={to}>
      <Plus size={14} aria-hidden="true" />
      {t('workspaceSettings.content.new', { defaultValue: 'New' })}
    </Link>
  );
};

/** One kind of owned objects; each row opens its editor in this workspace. */
const OwnedSection: React.FC<SectionProps> = ({ title, kind, items, workspaceKey }) => {
  const { t } = useTranslation();
  return (
    <section className="wss-section" data-testid={`content-${kind}`}>
      <div className="wss-section-head">
        <h2>{title} <small className="wss-readonly">{items.length}</small></h2>
        <NewLink to={creatorLink(kind, workspaceKey)} />
      </div>
      <ul className="wss-list">
        {items.length === 0 && <li className="wss-empty">{t('workspaceSettings.content.empty', { defaultValue: 'None yet.' })}</li>}
        {items.map(item => (
          <li key={item.id}>
            <Link className="wss-grow" to={editorLink(kind, item.id, workspaceKey)}>{item.name}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Everything the workspace owns: applications with their pages, the ontology, workflows, datasets and mapping lists. */
const ContentTab: React.FC<Props> = ({ settings }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [content, setContent] = useState<WorkspaceContentData | null>(null);
  const [error, setError] = useState('');
  const key = settings.key;

  useEffect(() => {
    fetchContent(getBackendUrl(), getApiHeaders(), key).then(setContent).catch(e => setError(settingsError(e)));
    // Once per workspace: auth callbacks may be new on every render.
  }, [key]);

  if (error) return <p className="wsa-errors" role="alert">{error}</p>;
  if (!content) return null;
  return (
    <>
      <section className="wss-section" data-testid="content-application">
        <div className="wss-section-head">
          <h2>{t('workspaceSettings.content.applications', { defaultValue: 'Applications and pages' })}</h2>
          <NewLink to={creatorLink('application', key)} />
        </div>
        <ul className="wss-list">
          {content.applications.length === 0 && (
            <li className="wss-empty">{t('workspaceSettings.content.empty', { defaultValue: 'None yet.' })}</li>
          )}
          {content.applications.flatMap(app => [
            <li key={`app-${app.id}`}>
              <AppIcon icon={app.icon} fallback="LayoutDashboard" size={15} />
              <Link className="wss-grow" to={editorLink('application', app.id, key)}>{app.name}</Link>
              <small className="wss-readonly">
                {t('workspaceSettings.content.pageCount', { defaultValue: '{{count}} pages', count: app.pages.length })}
              </small>
            </li>,
            ...app.pages.map(page => (
              <li key={`page-${page.id}`} className="wss-sub">
                <FileText size={13} aria-hidden="true" />
                <Link className="wss-grow" to={editorLink('page', page.id, key)}>{page.name}</Link>
              </li>
            ))
          ])}
        </ul>
      </section>
      <WorkspaceOntologySection workspaceKey={key} />
      <ServiceTargetPoliciesSection workspaceKey={key} />
      <OwnedSection title={t('workspaceSettings.content.workflows', { defaultValue: 'Workflows' })} kind="workflow"
        items={content.workflows} workspaceKey={key} />
      <OwnedSection title={t('workspaceSettings.content.datasets', { defaultValue: 'Datasets' })} kind="dataset"
        items={content.datasets} workspaceKey={key} />
      <OwnedSection title={t('workspaceSettings.content.mappingLists', { defaultValue: 'Mapping lists' })} kind="mappingList"
        items={content.mappingLists} workspaceKey={key} />
    </>
  );
};

export default ContentTab;
