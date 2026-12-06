import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { Plus, RefreshCw, X as XIcon, List, Puzzle, PanelTop, FileText, Sparkles, LayoutTemplate } from 'lucide-react';
import '../ui/capisco-tables.css';
import './appBuilderPages.css';
import PagePermissionsDialog from '../../appbuilder/components/PagePermissionsDialog';
import PageCheckDialog from '../../appbuilder/components/PageCheckDialog';
import { GenerateDashboardModal } from '../../appbuilder/components/panels/GenerateDashboardModal';
import { PageHeader, EmptyState } from '../ui';
import { usePageRename } from './pages/usePageRename';
import { usePageVersions } from './pages/usePageVersions';
import PageRow from './pages/PageRow';
import ApplicationPageGroup from './pages/ApplicationPageGroup';
import CreatePageDialog from './pages/CreatePageDialog';
import NewApplicationDialog from './pages/NewApplicationDialog';
import DeletePageDialog from './pages/DeletePageDialog';
import PageVersionsDialog from './pages/PageVersionsDialog';
import useBuilderWorkspace from '../WorkspaceOwnership/useBuilderWorkspace';
import BuilderWorkspaceLabel from '../WorkspaceOwnership/BuilderWorkspaceLabel';
import CopyApplicationDialog from '../WorkspaceOwnership/CopyApplicationDialog';
import { inPickedWorkspace } from '../WorkspaceOwnership/ownershipGroups';

const EMPTY_APP_FORM = {
  name: '',
  description: '',
  // eslint-disable-next-line house/no-loose-chrome -- This default is persisted as application metadata.
  color: '#2563eb',
  icon: 'LayoutDashboard'
};

const AppBuilderPages = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const navigate = useNavigate();
  const [designId] = useState(1);
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [newPageName, setNewPageName] = useState('');
  const [applications, setApplications] = useState([]);
  const [createPageFor, setCreatePageFor] = useState(null); // applicationId | 'none' | null
  // How a new page starts: empty, from templates, or from a dashboard import (the builder opens the window: ?start=)
  const [startWith, setStartWith] = useState('empty');
  const [newAppDialog, setNewAppDialog] = useState(false);
  const [expandedApps, setExpandedApps] = useState(new Set()); // app ids (or 'none') whose page list is open
  const [newAppForm, setNewAppForm] = useState(EMPTY_APP_FORM);
  const [permissionsPage, setPermissionsPage] = useState(null); // the page whose permissions are being maintained
  // the page whose configured queries are being checked ("check page")
  const [checkPage, setCheckPage] = useState(null);
  const [confirmDeletePage, setConfirmDeletePage] = useState(null);
  const [pageFilter, setPageFilter] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [copyApp, setCopyApp] = useState(null);
  const builder = useBuilderWorkspace();
  // Pages follow their application: the context workspace shows its applications (all of them for "All workspaces").
  const shownApps = applications.filter(a => inPickedWorkspace(a, builder.picked));

  const loadPages = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, apps] = await Promise.all([
        axios.get(`${getBackendUrl()}/api/appbuilder/v2/design/${designId}/pages`, { headers: getApiHeaders() }),
        axios.get(`${getBackendUrl()}/api/applications`, { headers: getApiHeaders() })
      ]);
      setPages(res.data || []);
      setApplications(Array.isArray(apps.data) ? apps.data : []);
    } catch (e) {
      setError(e.response?.data || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPages();
  }, []);

  // Opened from the workspace settings (?application=12): that application's pages are unfolded.
  const location = useLocation();
  const requestedApp = new URLSearchParams(location.search).get('application');
  useEffect(() => {
    if (requestedApp && applications.length) setExpandedApps(open => new Set(open).add(Number(requestedApp)));
  }, [requestedApp, applications.length]);

  const rename = usePageRename({ getBackendUrl, getApiHeaders, loadPages, setError, t });
  const pageVersions = usePageVersions({ getBackendUrl, getApiHeaders, pages, loadPages, setError, t });

  const createPage = async () => {
    try {
      let name = newPageName && newPageName.trim();
      if (!name) {
        // Fallback: generate a default name to avoid no-op UX
        const ts = new Date();
        const d = ts.toISOString().slice(0, 10);
        const time = ts.toTimeString().slice(0, 8);
        name = `Page ${d} ${time}`;
      }
      const applicationId = createPageFor && createPageFor !== 'none' ? createPageFor : null;
      const created = await axios.post(
        `${getBackendUrl()}/api/appbuilder/v2/design/${designId}/pages`,
        { name, applicationId },
        { headers: getApiHeaders(), withCredentials: true }
      );
      setNewPageName('');
      setCreatePageFor(null);
      const start = startWith;
      setStartWith('empty');
      if (start !== 'empty' && created?.data?.id) {
        navigate(`/appbuilder/${created.data.id}/edit?start=${start}`);
        return;
      }
      await loadPages();
    } catch (e) {
      setError(`${t('builder.createFailed', { defaultValue: 'Creating the page failed' })}: ${e.response?.data || e.message}`);
    }
  };

  const createApplication = async () => {
    if (!newAppForm.name.trim()) return;
    try {
      await axios.post(
        `${getBackendUrl()}/api/applications`,
        {
          name: newAppForm.name.trim(),
          description: newAppForm.description,
          color: newAppForm.color,
          icon: newAppForm.icon,
          type: 'BUILDER',
          active: true,
          sortOrder: 50
        },
        { headers: getApiHeaders(), params: builder.workspaceId ? { workspaceId: builder.workspaceId } : {} }
      );
      setNewAppDialog(false);
      setNewAppForm(EMPTY_APP_FORM);
      await loadPages();
    } catch (e) {
      setError(`${t('builder.createAppFailed', { defaultValue: 'Creating the application failed' })}: ${e.response?.data || e.message}`);
    }
  };

  // Assign the page to a different application (empty = remove the assignment)
  const assignPage = async (pageId, applicationId) => {
    try {
      await axios.put(`${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}`, { applicationId: applicationId || null }, { headers: getApiHeaders() });
      await loadPages();
    } catch (e) {
      setError(`${t('builder.assignFailed', { defaultValue: 'Assigning failed' })}: ${e.response?.data || e.message}`);
    }
  };

  const deletePage = async id => {
    try {
      await axios.delete(`${getBackendUrl()}/api/appbuilder/v2/pages/${id}`, { headers: getApiHeaders() });
      loadPages();
    } catch (e) {
      setError(`${t('builder.deleteFailed', { defaultValue: 'Deleting failed' })}: ${e.response?.data || e.message}`);
    } finally {
      setConfirmDeletePage(null);
    }
  };

  const publishDraft = async id => {
    try {
      await axios.post(`${getBackendUrl()}/api/appbuilder/v2/pages/${id}/publish`, null, { headers: getApiHeaders() });
      await loadPages();
    } catch (e) {
      setError(`${t('builder.publishFailed', { defaultValue: 'Publishing failed' })}: ${e.response?.data || e.message}`);
    }
  };

  const { versionsModalFor } = pageVersions;
  const activeVersionId = versionsModalFor ? (pages.find(p => p.id === versionsModalFor.id)?.activeVersion ?? versionsModalFor.activeVersion) : null;

  const q = pageFilter.trim().toLowerCase();
  const toggleGroup = groupId => {
    const next = new Set(expandedApps);
    if (next.has(groupId)) next.delete(groupId);
    else next.add(groupId);
    setExpandedApps(next);
  };
  const pageMatches = p => !q || `${p.name || ''} ${p.slug || ''} #${p.id}`.toLowerCase().includes(q);
  const openCreatePage = target => {
    setNewPageName('');
    setCreatePageFor(target);
  };

  return (
    <div className="space-y-4">
      {/* Studio catalog header - the compact Capisco header shared with /workflows */}
      <PageHeader
        title={t('builder.pagesTitle', { defaultValue: 'App Builder Pages' })}
        count={builder.workspaceId ? pages.filter(p => shownApps.some(a => a.id === p.applicationId)).length : pages.length}
        meta={
          <>
            {t('builder.appsCount', {
              defaultValue: '{{apps}} applications',
              apps: shownApps.filter(a => a.active !== false).length
            })}
            {pages.some(p => !p.applicationId) && (
              <>
                {' '}
                ·{' '}
                {t('builder.pagesUnassigned', {
                  defaultValue: '{{count}} without application',
                  count: pages.filter(p => !p.applicationId).length
                })}
              </>
            )}
          </>
        }
        search={{
          value: pageFilter,
          onChange: setPageFilter,
          placeholder: t('builder.filterPages', { defaultValue: 'Filter pages by name, slug or ID…' })
        }}
      >
        <BuilderWorkspaceLabel picked={builder.picked} workspace={builder.pickedWorkspace} />
        <button
          type="button"
          onClick={loadPages}
          disabled={loading}
          className="cx-btn cx-btn--icon"
          title={t('builder.refresh', { defaultValue: 'Refresh' })}
          aria-label={t('builder.refresh', { defaultValue: 'Refresh' })}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
        <button type="button" onClick={() => navigate('/appbuilder/list-management')} className="cx-btn">
          <List size={13} /> {t('builder.listManagement', { defaultValue: 'Reference lists' })}
        </button>
        <button type="button" onClick={() => navigate('/appbuilder/custom-widgets')} className="cx-btn">
          <Puzzle size={13} /> {t('widgets.title', { defaultValue: 'Custom widgets' })}
        </button>
        <button type="button" onClick={() => navigate('/appbuilder/forms')} className="cx-btn">
          <PanelTop size={13} /> {t('dialogs.title', { defaultValue: 'Forms' })}
        </button>
        <button type="button" onClick={() => navigate('/reports')} className="cx-btn">
          <FileText size={13} /> {t('reports.list.title', { defaultValue: 'Reports' })}
        </button>
        <button type="button" onClick={() => setGenerateOpen(true)} className="cx-btn">
          <Sparkles size={13} /> {t('generate.newPageButton', { defaultValue: 'New page from description' })}
        </button>
        <button type="button" onClick={() => setNewAppDialog(true)} className="cx-btn">
          <Plus size={13} /> {t('builder.newApplication', { defaultValue: 'New application' })}
        </button>
        <button type="button" onClick={() => openCreatePage('none')} className="cx-btn cx-btn--primary">
          <Plus size={13} /> {t('builder.createPage', { defaultValue: 'Create page' })}
        </button>
      </PageHeader>

      {error && (
        <div className="bg-red-50 border border-red-200 dark:border-red-800 text-red-800 rounded-md p-4 flex justify-between items-start">
          <span>{String(error)}</span>
          <button onClick={() => setError(null)} className="btn-icon-danger ml-4">
            <XIcon size={16} />
          </button>
        </div>
      )}

      {/* Pages grouped by application */}
      {loading ? (
        <div className="text-center p-6 text-gray-500 dark:text-gray-400 text-sm">{t('builder.loadingPages', { defaultValue: 'Loading pages...' })}</div>
      ) : pages.length === 0 && !applications.some(a => a.active !== false) ? (
        <div className="cx-panel" data-testid="appbuilder-empty">
          <EmptyState
            icon={LayoutTemplate}
            title={t('builder.empty.title', { defaultValue: 'No pages yet' })}
            description={t('builder.empty.description', { defaultValue: 'Create a first page, describe one in words, or start an application to group pages.' })}
          >
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openCreatePage('none')} className="cx-btn cx-btn--primary">
                <Plus size={13} /> {t('builder.empty.createPage', { defaultValue: 'Create first page' })}
              </button>
              <button type="button" onClick={() => setGenerateOpen(true)} className="cx-btn">
                <Sparkles size={13} /> {t('builder.empty.describePage', { defaultValue: 'Describe a page' })}
              </button>
              <button type="button" onClick={() => setNewAppDialog(true)} className="cx-btn">
                <Plus size={13} /> {t('builder.empty.newApplication', { defaultValue: 'New application' })}
              </button>
            </div>
          </EmptyState>
        </div>
      ) : (
        <>
          {[
            ...shownApps.filter(a => a.active !== false).map(a => ({ app: a, pages: pages.filter(p => p.applicationId === a.id && pageMatches(p)) })),
            { app: null, pages: builder.workspaceId ? [] : pages.filter(p => !p.applicationId && pageMatches(p)) }
          ]
            .filter(g => (q ? g.pages.length > 0 : g.app ? true : g.pages.length > 0))
            .map(g => {
              const groupId = g.app ? g.app.id : 'none';
              return (
                <ApplicationPageGroup
                  key={groupId}
                  app={g.app}
                  pageCount={g.pages.length}
                  open={Boolean(q) || expandedApps.has(groupId)}
                  onToggle={() => toggleGroup(groupId)}
                  onAddPage={() => openCreatePage(g.app ? g.app.id : 'none')}
                  onCopy={builder.workspaces.length > 1 ? setCopyApp : undefined}
                >
                  {g.pages.map(p => (
                    <PageRow
                      key={p.id}
                      page={p}
                      applications={applications}
                      rename={rename}
                      onAssign={assignPage}
                      onPublish={publishDraft}
                      onCheck={setCheckPage}
                      onVersions={pageVersions.openVersions}
                      onPermissions={setPermissionsPage}
                      onDelete={setConfirmDeletePage}
                    />
                  ))}
                </ApplicationPageGroup>
              );
            })}
        </>
      )}

      {createPageFor !== null && (
        <CreatePageDialog
          newPageName={newPageName}
          setNewPageName={setNewPageName}
          createPageFor={createPageFor}
          setCreatePageFor={setCreatePageFor}
          startWith={startWith}
          setStartWith={setStartWith}
          applications={applications}
          onCreate={createPage}
        />
      )}

      {newAppDialog && <NewApplicationDialog form={newAppForm} setForm={setNewAppForm} onClose={() => setNewAppDialog(false)} onCreate={createApplication} />}

      {confirmDeletePage && (
        <DeletePageDialog page={confirmDeletePage} onCancel={() => setConfirmDeletePage(null)} onConfirm={() => deletePage(confirmDeletePage.id)} />
      )}

      {/* Permissions (roles/groups per permission level + owner) */}
      {permissionsPage && (
        <PagePermissionsDialog pageId={permissionsPage.id} pageName={permissionsPage.name} onClose={() => setPermissionsPage(null)} onSaved={loadPages} />
      )}

      {/* Page check report: from the list the PUBLISHED revision is checked, the one business users see. The draft can be picked in the dialog. */}
      {checkPage && <PageCheckDialog pageId={checkPage.id} pageName={checkPage.name} onClose={() => setCheckPage(null)} />}

      {versionsModalFor && <PageVersionsDialog pageVersions={pageVersions} activeVersionId={activeVersionId} />}

      {copyApp && (
        <CopyApplicationDialog application={copyApp} workspaces={builder.workspaces} onClose={() => setCopyApp(null)}
          onCopied={loadPages} />
      )}

      <GenerateDashboardModal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        onAccepted={async res => {
          await loadPages();
          if (res?.pageId) {
            navigate(`/appbuilder/${res.pageId}/edit`);
          }
        }}
      />
    </div>
  );
};

export default AppBuilderPages;
