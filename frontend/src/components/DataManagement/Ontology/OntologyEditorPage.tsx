import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Navigation, Save, Search, Send, Settings, Share2, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import useWorkspaces from '../../../hooks/useWorkspaces';
import { CxButton, PageHeader, Tabs } from '../../ui';
import { workspaceSettingsPath } from '../../WorkspaceSettings/workspaceRights';
import { ontologyApi } from './ontologyApi';
import { countStatuses } from './ontologyDraft';
import { useOntologyEditor } from './useOntologyEditor';
import { DetectionPanel } from './DetectionPanel';
import { TypesTab } from './TypesTab';
import { RelationsTab } from './RelationsTab';
import { TaxonomiesTab, ReviewTarget } from './TaxonomiesTab';
import { TimeEventsTab } from './TimeEventsTab';
import { VersionsTab } from './VersionsTab';
import { GlobalAssignmentPanel } from './GlobalAssignmentPanel';
import { GLOBAL_SCOPE } from './ontologyTypes';
import type { NavigationEntry, OntologyScope } from './ontologyTypes';
import './ontology.css';
import './ontologyEditor.css';

type Tab = 'types' | 'relations' | 'taxonomies' | 'events' | 'versions';

/** The ontology of a workspace (or Global for administrators): detect, review, publish. Opened from the workspace settings as /ontology?workspace=key. */
const OntologyEditorPage: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, hasRole } = useAuth() as any;
  const { active } = useWorkspaces();
  const [params, setParams] = useSearchParams();
  const [scopes, setScopes] = useState<OntologyScope[]>([]);
  const [tab, setTab] = useState<Tab>('types');
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [navigation, setNavigation] = useState<NavigationEntry[]>([]);
  const [assigning, setAssigning] = useState(false);
  const backend = getBackendUrl();
  const headers = getApiHeaders();
  const headerKey = JSON.stringify(headers);
  const api = useMemo(() => ontologyApi(backend, headers), [backend, headerKey]);
  const admin = Boolean(hasRole?.('ADMIN'));

  useEffect(() => {
    api.scopes().then(setScopes).catch(() => setScopes([]));
  }, [api]);
  const fallback = scopes.find(s => s.key === active?.key) || scopes.find(s => !s.global) || scopes[0];
  const workspace = params.get('workspace') || fallback?.key || null;
  const scope = scopes.find(s => s.key === workspace);
  const editor = useOntologyEditor(api, workspace, t('ontology.loadFailed', { defaultValue: 'The ontology could not be loaded.' }));

  useEffect(() => {
    if (!workspace || workspace === GLOBAL_SCOPE) return setNavigation([]);
    api.navigation(workspace).then(setNavigation).catch(() => setNavigation([]));
  }, [api, workspace, editor.overview]);

  const draft = editor.overview?.draft || null;
  const published = editor.overview?.versions.find(v => v.state === 'PUBLISHED') || null;
  const { model } = editor;
  const open = countStatuses([...model.objectTypes, ...model.relations, ...model.timeEvents, ...model.taxonomies, ...model.specializations]).SUGGESTED;
  const tabs = [
    { id: 'types', label: t('ontology.tab.types', { defaultValue: 'Types' }), hint: String(model.objectTypes.length) },
    { id: 'relations', label: t('ontology.tab.relations', { defaultValue: 'Relations' }), hint: String(model.relations.length) },
    { id: 'taxonomies', label: t('ontology.tab.taxonomies', { defaultValue: 'Taxonomies' }), hint: String(model.taxonomies.length) },
    { id: 'events', label: t('ontology.tab.events', { defaultValue: 'Time events' }), hint: String(model.timeEvents.length) },
    { id: 'versions', label: t('ontology.tab.versions', { defaultValue: 'Versions' }), hint: String(editor.overview?.versions.length || 0) }
  ];
  const missingNavigation = navigation.some(n => !n.present);
  const state = draft
    ? t('ontology.state.draft', { defaultValue: 'Draft v{{n}} · {{open}} open', n: draft.versionNumber, open })
    : published
      ? t('ontology.state.published', { defaultValue: 'Published v{{n}}', n: published.versionNumber })
      : t('ontology.state.none', { defaultValue: 'Nothing published' });

  return (
    <div className="ont-page">
      <PageHeader title={t('ontology.title', { defaultValue: 'Ontology' })} meta={state}
        filters={
          <select className="ont-scope" aria-label={t('ontology.workspace', { defaultValue: 'Workspace' })} value={workspace || ''}
            onChange={e => setParams({ workspace: e.target.value }, { replace: true })}>
            {scopes.map(s => (
              <option key={s.key} value={s.key}>
                {s.global ? t('ontology.scope.global', { defaultValue: 'Global' }) : s.name}
              </option>
            ))}
          </select>
        }>
        {workspace && workspace !== GLOBAL_SCOPE && (
          <Link className="btn-ghost btn-sm" to={workspaceSettingsPath(workspace, 'content')}>
            <Settings className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.workspaceSettings', { defaultValue: 'Workspace settings' })}
          </Link>
        )}
        {workspace && workspace !== GLOBAL_SCOPE && published && (
          <Link className="btn-ghost btn-sm" to={`/objects?workspace=${encodeURIComponent(workspace)}`}>
            <Search className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.openObjects', { defaultValue: 'Objects' })}
          </Link>
        )}
        {admin && workspace === GLOBAL_SCOPE && (
          <CxButton size="sm" kind="ghost" aria-expanded={assigning} onClick={() => setAssigning(open => !open)}>
            <Share2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.global.assign', { defaultValue: 'Assign to workspaces' })}
          </CxButton>
        )}
        {missingNavigation && (
          <CxButton size="sm" kind="ghost" disabled={editor.busy}
            onClick={() => workspace && api.addNavigation(workspace).then(setNavigation).catch(() => undefined)}>
            <Navigation className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.addNavigation', { defaultValue: 'Add Objects to navigation' })}
          </CxButton>
        )}
        {draft && (
          <CxButton size="sm" kind="ghost" disabled={editor.busy} onClick={editor.discard}>
            <Trash2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.discard', { defaultValue: 'Discard draft' })}
          </CxButton>
        )}
        {editor.dirty && (
          <CxButton size="sm" kind="default" disabled={editor.busy} onClick={editor.save}>
            <Save className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.save', { defaultValue: 'Save' })}
          </CxButton>
        )}
        <CxButton size="sm" kind="primary" disabled={editor.busy || (!draft && !editor.dirty)} onClick={editor.publish}>
          <Send className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('ontology.publish', { defaultValue: 'Publish' })}
        </CxButton>
      </PageHeader>

      {editor.errors.length > 0 && (
        <div className="ont-errors" role="alert">
          <ul>
            {editor.errors.map(error => <li key={error}>{error}</li>)}
          </ul>
        </div>
      )}

      {assigning && admin && workspace === GLOBAL_SCOPE && <GlobalAssignmentPanel api={api} onClose={() => setAssigning(false)} />}

      {workspace && (
        <DetectionPanel api={api} workspace={workspace} admin={admin} job={editor.job} busy={editor.busy} onDetect={editor.detect} onCancel={editor.cancel} />
      )}

      <Tabs idBase="ont" label={t('ontology.title', { defaultValue: 'Ontology' })} tabs={tabs} active={tab} onChange={(id: string) => setTab(id as Tab)} />
      <section className="ont-panel" role="tabpanel" id="ont-panel" aria-labelledby={`ont-tab-${tab}`} data-scope={scope?.key}>
        {tab === 'types' && <TypesTab editor={editor} onReview={target => { setReview(target); setTab('taxonomies'); }} />}
        {tab === 'relations' && <RelationsTab editor={editor} />}
        {tab === 'taxonomies' && <TaxonomiesTab editor={editor} review={review} onReview={setReview} />}
        {tab === 'events' && <TimeEventsTab editor={editor} />}
        {tab === 'versions' && <VersionsTab editor={editor} />}
      </section>
    </div>
  );
};

export default OntologyEditorPage;
