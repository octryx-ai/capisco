import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Plus, Pencil, Trash2, X, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { AppIcon } from '../../../appbuilder/utils/AppIcon';
import { DialogShell, PageHeader } from '../../ui';
import '../../ui/capisco-tables.css';
import { appSlug } from '../../../appbuilder/utils/slug';
import MenuManagement from '../menu/MenuManagement';

import { ApplicationEditDialog } from './ApplicationEditDialog';
// Admin management for applications: the bundles of pages a business user
// opens from the start page. Sections of the global menu are assigned here.
const emptyForm = {
  name: '',
  // English address name: /<slug>/<page>. Empty = derived from the name.
  slug: '',
  description: '',
  icon: 'fas fa-shield-halved',
  // eslint-disable-next-line house/no-loose-chrome -- This is a persisted application colour that administrators can edit.
  color: '#2563eb',
  type: 'BUILDER',
  externalUrl: '',
  startPath: '',
  // Stages the application exists on (APP_STAGE of the installation), e.g. "non-prod"; empty = everywhere.
  stages: '',
  sortOrder: 0,
  active: true,
  // Only meaningful for an application with a module JAR behind it. An
  // application built here has nothing to switch off - its pages ARE the
  // application - so the switch is not offered for one.
  moduleId: null,
  moduleEnabled: true,
  roles: '',
  sectionIds: []
};

const ApplicationManagement = ({ initialTab = 'applications' }) => {
  const [searchParams] = useSearchParams();
  const { getApiHeaders, getBackendUrl } = useAuth();
  const { translate } = useDynamicTranslation();
  const [activeTab, setActiveTab] = useState(() => (searchParams.get('tab') === 'menus' ? 'menus' : initialTab));
  const [applications, setApplications] = useState([]);
  const [sections, setSections] = useState([]);
  const [editing, setEditing] = useState(null); // null | {id?: number, ...form}
  const [confirmDelete, setConfirmDelete] = useState(null); // null | app
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const backendUrl = getBackendUrl();
    const headers = getApiHeaders();
    try {
      const [apps, secs] = await Promise.all([
        axios.get(`${backendUrl}/api/applications`, { headers }),
        axios.get(`${backendUrl}/api/applications/sections`, { headers })
      ]);
      setApplications(apps.data);
      setSections(secs.data);
      setError(null);
    } catch (e) {
      setError('Failed to load applications');
    }
    setLoading(false);
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    setActiveTab(searchParams.get('tab') === 'menus' ? 'menus' : initialTab);
  }, [initialTab, searchParams]);

  useEffect(() => {
    load();
  }, [load]);

  const startCreate = () => setEditing({ ...emptyForm });

  const startEdit = app =>
    setEditing({
      id: app.id,
      name: app.name || '',
      slug: app.slug || '',
      description: app.description || '',
      icon: app.icon || '',
      color: app.color || '#2563eb',
      type: app.type || 'BUILDER',
      externalUrl: app.externalUrl || '',
      startPath: app.startPath || '',
      stages: app.stages || '',
      sortOrder: app.sortOrder ?? 0,
      active: app.active !== false,
      moduleId: app.moduleId || null,
      moduleEnabled: app.moduleEnabled !== false,
      roles: (app.roles || []).join(', '),
      sectionIds: sections.filter(s => s.applicationId === app.id).map(s => s.id)
    });

  const save = async () => {
    const backendUrl = getBackendUrl();
    const headers = getApiHeaders();
    const payload = {
      name: editing.name.trim(),
      // always sent: "" clears a maintained address (null would keep it)
      // (the server shapes it into an address)
      slug: editing.slug.trim(),
      description: editing.description.trim() || null,
      icon: editing.icon.trim() || null,
      color: editing.color.trim() || null,
      type: editing.type,
      externalUrl: editing.type === 'EXTERNAL' ? editing.externalUrl.trim() || null : null,
      startPath: editing.startPath.trim() || null,
      stages: editing.stages.trim() || null,
      sortOrder: Number(editing.sortOrder) || 0,
      active: editing.active,
      moduleEnabled: editing.moduleEnabled,
      roles: editing.roles
        .split(',')
        .map(r => r.trim())
        .filter(Boolean)
    };
    if (!payload.name) {
      setError('Name is required');
      return;
    }
    try {
      let appId = editing.id;
      if (appId) {
        await axios.put(`${backendUrl}/api/applications/${appId}`, payload, { headers });
      } else {
        const created = await axios.post(`${backendUrl}/api/applications`, payload, { headers });
        appId = created.data.id;
      }
      await axios.put(`${backendUrl}/api/applications/${appId}/sections`, { sectionIds: editing.sectionIds }, { headers });
      setEditing(null);
      setError(null);
      await load();
    } catch (e) {
      setError(e?.response?.status === 409 ? 'Another application already uses this address' : 'Saving failed');
    }
  };

  // Some (embedded) browsers suppress window.confirm silently -
  // then deleting simply did nothing. Our own dialog instead of a browser popup.
  const remove = async app => {
    try {
      await axios.delete(`${getBackendUrl()}/api/applications/${app.id}`, { headers: getApiHeaders() });
      setConfirmDelete(null);
      await load();
    } catch (e) {
      setConfirmDelete(null);
      setError('Deleting failed');
    }
  };

  const toggleSection = id => {
    setEditing(prev => ({
      ...prev,
      sectionIds: prev.sectionIds.includes(id) ? prev.sectionIds.filter(s => s !== id) : [...prev.sectionIds, id]
    }));
  };

  const tabs = [
    { id: 'applications', label: translate('applicationAdmin.tab.applications', 'Applications'), count: applications.length },
    { id: 'menus', label: translate('applicationAdmin.tab.menus', 'Navigation & menus') }
  ];

  return (
    <div>
      <PageHeader
        title={translate('applicationAdmin.title', 'Applications & Navigation')}
        description={translate(
          'applicationAdmin.description',
          'Bundle pages into applications shown on the start page and manage their sidebar navigation sections.'
        )}
      >
        {activeTab === 'applications' && (
          <button type="button" onClick={startCreate} className="cx-btn cx-btn--primary">
            <Plus size={13} /> {translate('applicationAdmin.new', 'New application')}
          </button>
        )}
      </PageHeader>

      <div className="admin-directory-tabs" role="tablist" aria-label={translate('applicationAdmin.title', 'Applications & Navigation')}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`apps-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls="apps-tab-panel"
            onClick={() => setActiveTab(tab.id)}
            className="admin-directory-tab"
          >
            {tab.label}
            {tab.count !== undefined && !loading && <span className="cx-badge">{tab.count}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="apps-tab-panel" aria-labelledby={`apps-tab-${activeTab}`}>
        {activeTab === 'menus' ? (
          <MenuManagement embedded />
        ) : (
          <>
            {error && (
              <div className="admin-directory-notice admin-directory-notice--error" role="alert">
                <AlertCircle size={14} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="cx-table-card">
              <div className="overflow-x-auto">
                <table className="cx-table admin-directory-table">
                  <colgroup>
                    <col style={{ width: '25%' }} />
                    <col style={{ width: '96px' }} />
                    <col style={{ width: '23%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '80px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">{translate('applicationAdmin.col.application', 'Application')}</th>
                      <th scope="col">{translate('applicationAdmin.col.type', 'Type')}</th>
                      <th scope="col">{translate('applicationAdmin.col.startPath', 'Start path')}</th>
                      <th scope="col">{translate('applicationAdmin.col.sections', 'Sections')}</th>
                      <th scope="col">{translate('applicationAdmin.col.roles', 'Roles')}</th>
                      <th scope="col">
                        <span className="sr-only">{translate('adminShell.actions', 'Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr className="admin-directory-empty-row">
                        <td colSpan={6}>
                          <div className="admin-directory-empty">
                            <p className="admin-directory-empty__text">{translate('adminShell.loading', 'Loading...')}</p>
                          </div>
                        </td>
                      </tr>
                    ) : applications.length === 0 ? (
                      <tr className="admin-directory-empty-row">
                        <td colSpan={6}>
                          <div className="admin-directory-empty">
                            <p className="admin-directory-empty__title">{translate('applicationAdmin.empty.title', 'No applications yet')}</p>
                            <p className="admin-directory-empty__text">
                              {translate('applicationAdmin.empty.text', 'Create the first one with "New application".')}
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      applications.map(app => {
                        const appSecs = sections.filter(s => s.applicationId === app.id).map(s => s.title);
                        return (
                          <tr key={app.id}>
                            <td>
                              <div className="admin-directory-namecell">
                                <span
                                  className="admin-directory-icon-tile"
                                  // eslint-disable-next-line house/background-needs-text-color
                                  style={{ backgroundColor: `${app.color || '#2563eb'}1a`, borderColor: 'transparent' }}
                                >
                                  <AppIcon icon={app.icon} fallback="LayoutGrid" size={13} color={app.color || '#2563eb'} />
                                </span>
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(app)}
                                    className="cx-table__name text-left"
                                    style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer', minWidth: 0 }}
                                    title={app.name}
                                  >
                                    {app.name}
                                  </button>
                                  {app.active === false && (
                                    <span className="cx-badge cx-badge--sm cx-badge--warn">{translate('applications.badgeInactive', 'inactive')}</span>
                                  )}
                                  {app.moduleEnabled === false && (
                                    <span className="cx-badge cx-badge--sm admin-directory-badge--danger">
                                      {translate('applications.badgeSwitchedOff', 'switched off')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="cx-badge cx-badge--sm admin-directory-badge--mono">{app.type}</span>
                            </td>
                            <td title={app.startPath || app.externalUrl || ''}>
                              <span className="admin-directory-mono admin-directory-truncate">{app.startPath || app.externalUrl || '—'}</span>
                            </td>
                            <td className="admin-directory-muted" title={appSecs.join(', ')}>
                              <span className="admin-directory-truncate">{appSecs.length > 0 ? appSecs.join(', ') : '—'}</span>
                            </td>
                            <td className="admin-directory-muted" title={(app.roles || []).join(', ')}>
                              <span className="admin-directory-truncate">
                                {app.roles && app.roles.length > 0 ? app.roles.join(', ') : translate('applicationAdmin.allRoles', 'All')}
                              </span>
                            </td>
                            <td className="admin-directory-actions-cell">
                              <div className="cx-table__actions">
                                <button type="button" onClick={() => startEdit(app)} title={translate('common.edit', 'Edit')} className="cx-btn cx-btn--icon">
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(app)}
                                  title={translate('common.delete', 'Delete')}
                                  className="cx-btn cx-btn--icon cx-btn--danger"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {confirmDelete && (
        <DialogShell onClose={() => setConfirmDelete(null)} width="28rem" labelledBy="applicationmanagement-dialog-title" role="alertdialog">
          <div className="p-6">
            <h2 id="applicationmanagement-dialog-title" className="text-base font-semibold text-gray-900 mb-2">
              Delete application
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">Delete "{confirmDelete.name}"? Its menu sections are released, pages are kept.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">
                Cancel
              </button>
              <button onClick={() => remove(confirmDelete)} className="btn-danger">
                Delete
              </button>
            </div>
          </div>
        </DialogShell>
      )}

      {editing && (
        <ApplicationEditDialog
          editing={editing}
          setEditing={setEditing}
          save={save}
          sections={sections}
          toggleSection={toggleSection}
          translate={translate}
          applications={applications}
        />
      )}
    </div>
  );
};

export default ApplicationManagement;
