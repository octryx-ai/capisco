import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as Lucide from 'lucide-react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { WORKSPACE_COLORS, WORKSPACES_CHANGED, workspaceIconColor } from '../../hooks/useWorkspaces';
import WorkspaceColorPicker from './WorkspaceColorPicker';
import { radioKeys } from './radioKeys';
import './Workspaces.css';

/*
 * Administration > Workspaces: the built-in administration workspace can be renamed and recoloured, not deleted.
 * Deep links: /workspaces?edit=<key> opens a workspace, ?new=1 a new one.
 */

interface StoredWorkspace {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  icon: string;
  color: string;
  sortOrder: number;
  builtIn: boolean;
  applicationIds: number[];
}
interface Application {
  id: number;
  name: string;
  active?: boolean;
  type?: string;
}
type Draft = Omit<StoredWorkspace, 'id' | 'builtIn'> & { id?: number; builtIn?: boolean };

/** A starting set that fits the work Capisco is used for; search reaches every Lucide icon. */
const SUGGESTED_ICONS = [
  'ShieldAlert',
  'Scale',
  'Cpu',
  'Settings',
  'CreditCard',
  'Landmark',
  'Search',
  'Briefcase',
  'Users',
  'FileText',
  'ChartColumn',
  'Globe',
  'Database',
  'GitBranch',
  'Bell',
  'Lock',
  'Server',
  'Workflow',
  'Radar',
  'Fingerprint',
  'Receipt',
  'Gavel',
  'FlaskConical',
  'LayoutGrid'
];

const ALL_ICONS = Object.keys(Lucide).filter(name => /^[A-Z][A-Za-z0-9]*$/.test(name) && !name.endsWith('Icon') && !name.startsWith('Lucide'));

const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

const emptyDraft = (): Draft => ({ key: '', name: '', description: '', icon: 'LayoutGrid', color: WORKSPACE_COLORS[0], sortOrder: 50, applicationIds: [] });

export const WorkspaceTileIcon: React.FC<{ icon: string; color: string; size: number }> = ({ icon, color, size }) => (
  <span className="wsa-tile" style={{ width: size, height: size, background: color, color: workspaceIconColor(color) }} aria-hidden="true">
    <AppIcon icon={icon} fallback="LayoutGrid" size={Math.round(size * 0.58)} color="currentColor" />
  </span>
);

const WorkspacesAdmin: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [params, setParams] = useSearchParams();
  const [workspaces, setWorkspaces] = useState<StoredWorkspace[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [keyTouched, setKeyTouched] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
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

  const icons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return SUGGESTED_ICONS;
    return ALL_ICONS.filter(name => name.toLowerCase().includes(q)).slice(0, 48);
  }, [iconQuery]);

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
      applicationIds: draft.applicationIds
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
                'A workspace groups the applications for one kind of work. It has no rights of its own: users see it when they may open at least one of its applications.'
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

            <div className="wsa-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <h2>{t('workspaces.icon', { defaultValue: 'Icon' })}</h2>
                <input
                  type="search"
                  className="wsa-input"
                  style={{ width: 240 }}
                  value={iconQuery}
                  onChange={e => setIconQuery(e.target.value)}
                  placeholder={t('workspaces.iconSearch', { defaultValue: 'Search icons, e.g. chart' })}
                  aria-label={t('workspaces.iconSearch', { defaultValue: 'Search icons, e.g. chart' })}
                />
              </div>
              <div
                className="wsa-icons"
                role="radiogroup"
                aria-label={t('workspaces.icon', { defaultValue: 'Icon' })}
                onKeyDown={radioKeys(icons, icons.includes(draft.icon) ? draft.icon : icons[0], icon => update({ icon }), 8)}
              >
                {icons.map(name => (
                  <button
                    key={name}
                    type="button"
                    role="radio"
                    className="wsa-icon"
                    aria-checked={draft.icon === name}
                    tabIndex={draft.icon === name || (!icons.includes(draft.icon) && name === icons[0]) ? 0 : -1}
                    title={name}
                    aria-label={name}
                    onClick={() => update({ icon: name })}
                  >
                    <AppIcon icon={name} fallback="LayoutGrid" size={20} color="currentColor" />
                  </button>
                ))}
                {icons.length === 0 && <span className="wsa-empty">{t('workspaces.noIcon', { defaultValue: 'No icon matches.' })}</span>}
              </div>

              <WorkspaceColorPicker value={draft.color} onChange={color => update({ color })} />
              <div className="wsa-preview" aria-label={t('workspaces.preview', { defaultValue: 'Preview' })}>
                <span className="wsa-switch-row">
                  <WorkspaceTileIcon icon={draft.icon} color={draft.color} size={36} />
                  <span>
                    <b>{draft.name || t('workspaces.unnamed', { defaultValue: 'New workspace' })}</b>
                    <small>{t('workspaces.appCount', { defaultValue: '{{count}} applications', count: draft.applicationIds.length })}</small>
                  </span>
                </span>
              </div>
            </div>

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
              <button type="button" className="wsa-btn is-primary" disabled={busy || !draft.name.trim() || !draft.key} onClick={save}>
                {draft.id ? t('props.common.save', { defaultValue: 'Save' }) : t('workspaces.create', { defaultValue: 'Create workspace' })}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default WorkspacesAdmin;
