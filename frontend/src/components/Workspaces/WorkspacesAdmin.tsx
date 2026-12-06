import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, Settings, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WORKSPACES_CHANGED } from '../../hooks/useWorkspaces';
import { emptyDraft, slug } from './workspaceDraft';
import type { Application, Draft, StoredWorkspace } from './workspaceDraft';
import WorkspaceIconCard, { WorkspaceTileIcon } from './WorkspaceIconCard';
import './Workspaces.css';
import WorkspaceOwnersField from '../WorkspaceOwnership/WorkspaceOwnersField';
import MigrationReportPanel from '../WorkspaceOwnership/MigrationReportPanel';
import { workspaceSettingsPath } from '../WorkspaceSettings/workspaceRights';

/*
 * Administration > Workspaces: every workspace with its owners; administrators create, order and delete workspaces and
 * name the owners, who manage the rest in the workspace settings. Deep links: ?edit=<key> opens one, ?new=1 a new one.
 */

const WorkspacesAdmin: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [params, setParams] = useSearchParams();
  const [workspaces, setWorkspaces] = useState<StoredWorkspace[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [keyTouched, setKeyTouched] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const api = `${getBackendUrl()}/api/workspaces`;
  const load = useCallback(async () => {
    const headers = getApiHeaders();
    const [ws, apps] = await Promise.all([axios.get(api, { headers }), axios.get(`${getBackendUrl()}/api/applications`, { headers })]);
    setWorkspaces(Array.isArray(ws.data) ? ws.data : []);
    setApplications(Array.isArray(apps.data) ? apps.data : []);
    return Array.isArray(ws.data) ? (ws.data as StoredWorkspace[]) : [];
  }, [api, getApiHeaders, getBackendUrl]);

  // Once per visit: a new getApiHeaders identity must not reload and reset the editor.
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (loadedOnce.current) return;
    loadedOnce.current = true;
    load()
      .then(list => {
        const edit = params.get('edit');
        if (params.get('new')) {
          setDraft(emptyDraft());
          setKeyTouched(false);
          return;
        }
        const found = list.find(w => w.key === edit) || list[0];
        if (found) {
          setDraft({ ...found });
          setKeyTouched(true);
        }
      })
      .catch(() => setErrors([t('workspaces.loadFailed', { defaultValue: 'Workspaces could not be loaded.' })]));
    // Only on first load; later selection goes through select().
  }, [load]);

  const select = (ws: StoredWorkspace | null) => {
    setErrors([]);
    setStatus('');
    if (ws) {
      setDraft({ ...ws });
      setKeyTouched(true);
      setParams({ edit: ws.key }, { replace: true });
    } else {
      setDraft(emptyDraft());
      setKeyTouched(false);
      setParams({ new: '1' }, { replace: true });
    }
  };

  const update = (patch: Partial<Draft>) =>
    setDraft(current => {
      if (!current) return current;
      const next = { ...current, ...patch };
      if (patch.name !== undefined && !keyTouched && !current.id) next.key = slug(patch.name);
      return next;
    });

  const appName = (id: number) => applications.find(a => a.id === id)?.name || `#${id}`;
  const inOtherWorkspace = (id: number) => workspaces.find(w => w.id !== draft?.id && w.applicationIds.includes(id));
  const addable = applications.filter(a => !draft?.applicationIds.includes(a.id));
  const move = (index: number, delta: number) => {
    if (!draft) return;
    const ids = [...draft.applicationIds];
    const [item] = ids.splice(index, 1);
    ids.splice(index + delta, 0, item);
    update({ applicationIds: ids });
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setErrors([]);
    setStatus('');
    const body = {
      key: draft.key,
      name: draft.name,
      description: draft.description || null,
      icon: draft.icon,
      color: draft.color,
      sortOrder: draft.sortOrder,
      applicationIds: draft.applicationIds,
      startPath: draft.startPath?.trim() || null,
      owners: draft.owners || []
    };
    try {
      const headers = getApiHeaders();
      const response = draft.id ? await axios.put(`${api}/${draft.id}`, body, { headers }) : await axios.post(api, body, { headers });
      const list = await load();
      const saved = list.find(w => w.id === response.data.id);
      if (saved) {
        setDraft({ ...saved });
        setParams({ edit: saved.key }, { replace: true });
      }
      setStatus(t('workspaces.saved', { defaultValue: 'Saved. Users see the change on their next page load.' }));
      window.dispatchEvent(new Event(WORKSPACES_CHANGED));
    } catch (error: any) {
      const list = error.response?.data?.errors;
      setErrors(Array.isArray(list) && list.length ? list : [t('workspaces.saveFailed', { defaultValue: 'Saving failed.' })]);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!draft?.id || draft.builtIn) return;
    setBusy(true);
    setErrors([]);
    try {
      await axios.delete(`${api}/${draft.id}`, { headers: getApiHeaders() });
      const list = await load();
      setStatus(
        t('workspaces.deleted', { defaultValue: 'Workspace deleted. Its applications stay; users without another workspace find them under “Applications”.' })
      );
      window.dispatchEvent(new Event(WORKSPACES_CHANGED));
      if (list[0]) {
        setDraft({ ...list[0] });
        setParams({ edit: list[0].key }, { replace: true });
      } else setDraft(null);
    } catch (error: any) {
      setErrors(error.response?.data?.errors || [t('workspaces.deleteFailed', { defaultValue: 'Deleting failed.' })]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="wsa">
      <div className="wsa-head">
        <div>
          <div className="wsa-eyebrow">{t('workspaces.eyebrow', { defaultValue: 'Administration' })}</div>
          <h1>{t('workspaces.title', { defaultValue: 'Workspaces' })}</h1>
          <p className="wsa-lead">
            {t('workspaces.lead', {
              defaultValue:
                'A workspace groups the applications for one kind of work. Users see it when they may open one of its applications; its owners and builders also open its settings with the gear next to its name.'
            })}
          </p>
          <p className="wsa-lead">
            {t('workspaces.translated', {
              defaultValue:
                'Write name and description in English, the default language. The language synchronisation translates them into every active language.'
            })}
          </p>
        </div>
      </div>

      <div className="wsa-grid">
        <nav className="wsa-list" aria-label={t('workspaces.title', { defaultValue: 'Workspaces' })}>
          {workspaces.map(ws => (
            <button key={ws.id} type="button" className="wsa-row" aria-current={draft?.id === ws.id} onClick={() => select(ws)}>
              <WorkspaceTileIcon icon={ws.icon} color={ws.color} size={32} />
              <span>
                <b>{ws.name}</b>
                <small>{t('workspaces.appCount', { defaultValue: '{{count}} applications', count: ws.applicationIds.length })}</small>
                {!ws.builtIn && (
                  <small data-testid="workspace-owners">
                    {(ws.owners || []).length
                      ? t('workspaces.ownedBy', { defaultValue: 'Owner: {{names}}', names: (ws.owners || []).join(', ') })
                      : t('workspaces.noOwner', { defaultValue: 'No owner yet' })}
                  </small>
                )}
              </span>
              {ws.builtIn && <span className="wsa-chip">{t('workspaces.builtIn', { defaultValue: 'built in' })}</span>}
            </button>
          ))}
          <button type="button" className="wsa-add" onClick={() => select(null)}>
            <Plus size={16} />
            {t('workspaces.new', { defaultValue: 'New workspace' })}
          </button>
        </nav>

        {!draft && (status || errors.length > 0) && (
          <div className="wsa-editor">
            {status && (
              <p className="wsa-status" role="status">
                {status}
              </p>
            )}
            {errors.length > 0 && (
              <ul className="wsa-errors" role="alert">
                {errors.map(e => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {draft && (
          <div className="wsa-editor">
            {status && (
              <p className="wsa-status" role="status">
                {status}
              </p>
            )}
            {errors.length > 0 && (
              <ul className="wsa-errors" role="alert">
                {errors.map(e => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}

            <div className="wsa-card">
              <div className="wsa-fields">
                <label className="wsa-field" htmlFor="wsa-name">
                  {t('workspaces.name', { defaultValue: 'Name' })}
                  <input id="wsa-name" className="wsa-input" value={draft.name} maxLength={80} onChange={e => update({ name: e.target.value })} />
                </label>
                <label className="wsa-field" htmlFor="wsa-key">
                  {t('workspaces.key', { defaultValue: 'Short name in the address' })}
                  <input
                    id="wsa-key"
                    className="wsa-input is-mono"
                    value={draft.key}
                    maxLength={40}
                    disabled={Boolean(draft.id)}
                    aria-describedby="wsa-key-hint"
                    onChange={e => {
                      setKeyTouched(true);
                      update({ key: slug(e.target.value) });
                    }}
                  />
                  <small id="wsa-key-hint">
                    {draft.id
                      ? t('workspaces.keyFixed', { defaultValue: 'Fixed after creation: translations and saved preferences use it.' })
                      : t('workspaces.keyHint', { defaultValue: 'Cannot be changed later.' })}
                  </small>
                </label>
                <label className="wsa-field is-wide" htmlFor="wsa-desc">
                  {t('workspaces.description', { defaultValue: 'Description' })}
                  <input
                    id="wsa-desc"
                    className="wsa-input"
                    value={draft.description || ''}
                    maxLength={500}
                    onChange={e => update({ description: e.target.value })}
                  />
                </label>
                <label className="wsa-field is-wide" htmlFor="wsa-start">
                  {t('workspaces.startPath', { defaultValue: 'Start path' })}{' '}
                  <small>
                    {t('workspaces.startPathHint', {
                      defaultValue: 'Page or route the workspace opens at, e.g. /appbuilder/12/view (it travels with the page in a staging export). Empty = the start page with its applications.'
                    })}
                  </small>
                  <input
                    id="wsa-start"
                    className="wsa-input"
                    value={draft.startPath || ''}
                    maxLength={255}
                    placeholder="/appbuilder/12/view"
                    onChange={e => update({ startPath: e.target.value })}
                  />
                </label>
                {!draft.builtIn && <WorkspaceOwnersField owners={draft.owners || []} onChange={owners => update({ owners })} />}
                <label className="wsa-field" htmlFor="wsa-order">
                  {t('workspaces.order', { defaultValue: 'Order' })}{' '}
                  <small>{t('workspaces.orderHint', { defaultValue: 'Lower comes first; Administration stays last.' })}</small>
                  <input
                    id="wsa-order"
                    type="number"
                    min={0}
                    max={10000}
                    className="wsa-input"
                    value={draft.sortOrder}
                    onChange={e => update({ sortOrder: Number(e.target.value) || 0 })}
                  />
                </label>
              </div>
            </div>

            <WorkspaceIconCard
              icon={draft.icon}
              color={draft.color}
              name={draft.name}
              appCount={draft.applicationIds.length}
              onChange={patch => update(patch)}
            />

            <div className="wsa-card">
              <h2>{t('workspaces.applications', { defaultValue: 'Applications' })}</h2>
              {draft.builtIn && (
                <p className="wsa-empty" style={{ padding: 0 }}>
                  {t('workspaces.adminHint', {
                    defaultValue: 'Administration always shows the system pages (users, roles, App Builder, …). Applications added here appear in addition.'
                  })}
                </p>
              )}
              <div className="wsa-apps">
                {draft.applicationIds.length === 0 && <div className="wsa-empty">{t('workspaces.noApps', { defaultValue: 'No applications yet.' })}</div>}
                {draft.applicationIds.map((id, index) => {
                  const other = inOtherWorkspace(id);
                  return (
                    <div className="wsa-app" key={id}>
                      <span>
                        {appName(id)}
                        {other && <small> · {t('workspaces.alsoIn', { defaultValue: 'also in {{name}}', name: other.name })}</small>}
                      </span>
                      <span className="wsa-app-actions">
                        <button
                          type="button"
                          className="wsa-btn is-icon"
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                          aria-label={t('workspaces.up', { defaultValue: 'Move up' })}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="wsa-btn is-icon"
                          disabled={index === draft.applicationIds.length - 1}
                          onClick={() => move(index, 1)}
                          aria-label={t('workspaces.down', { defaultValue: 'Move down' })}
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="wsa-btn is-icon"
                          onClick={() => update({ applicationIds: draft.applicationIds.filter(x => x !== id) })}
                          aria-label={t('workspaces.removeApp', { defaultValue: 'Remove {{name}}', name: appName(id) })}
                        >
                          <X size={14} />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
              {addable.length > 0 && (
                <label className="wsa-field" htmlFor="wsa-add-app">
                  {t('workspaces.addApp', { defaultValue: 'Add application' })}
                  <select
                    id="wsa-add-app"
                    className="wsa-input"
                    value=""
                    onChange={e => {
                      const id = Number(e.target.value);
                      if (id) update({ applicationIds: [...draft.applicationIds, id] });
                    }}
                  >
                    <option value="">{t('workspaces.choose', { defaultValue: 'Choose…' })}</option>
                    {addable.map(a => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.active === false ? ` (${t('workspaces.inactive', { defaultValue: 'inactive' })})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="wsa-actions">
              {draft.id && !draft.builtIn && (
                <button type="button" className="wsa-btn is-danger" disabled={busy} onClick={remove}>
                  {t('workspaces.delete', { defaultValue: 'Delete workspace' })}
                </button>
              )}
              <span className="wsa-spacer" />
              {draft.id && !draft.builtIn && (
                <Link className="wsa-btn" to={workspaceSettingsPath(draft.key)}>
                  <Settings size={14} aria-hidden="true" />
                  {t('workspaceSettings.open', { defaultValue: 'Workspace settings' })}
                </Link>
              )}
              <button type="button" className="wsa-btn is-primary" disabled={busy || !draft.name.trim() || !draft.key} onClick={save}>
                {draft.id ? t('props.common.save', { defaultValue: 'Save' }) : t('workspaces.create', { defaultValue: 'Create workspace' })}
              </button>
            </div>
          </div>
        )}
      </div>
      <MigrationReportPanel />
    </section>
  );
};

export default WorkspacesAdmin;
