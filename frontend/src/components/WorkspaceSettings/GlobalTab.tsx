import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { OWNERSHIP_API, OwnerInfo, setAssignments } from '../WorkspaceOwnership/ownershipApi';
import { fetchGlobals, GlobalsByKind, settingsError, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
}

const kindLabel = (t: (key: string, options: { defaultValue: string }) => string, kind: string): string => ({
  WORKFLOW: t('workspaceSettings.global.workflows', { defaultValue: 'Workflows' }),
  DATASET: t('workspaceSettings.global.datasets', { defaultValue: 'Datasets' }),
  MAPPING_LIST: t('workspaceSettings.global.mappingLists', { defaultValue: 'Mapping lists' }),
  DATA_SOURCE: t('workspaceSettings.global.dataSources', { defaultValue: 'Data sources' }),
  SERVICE_CONNECTION: t('workspaceSettings.global.serviceConnections', { defaultValue: 'Service connections' }),
  CONNECTOR: t('workspaceSettings.global.connectors', { defaultValue: 'Connectors' }),
  VARIABLE: t('workspaceSettings.global.variables', { defaultValue: 'Variables' })
}[kind] || kind);

/** The Global objects assigned to this workspace; administrators assign and remove them, everyone else reads. */
const GlobalTab: React.FC<Props> = ({ settings }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const admin = settings.rights.admin;
  const [globals, setGlobals] = useState<GlobalsByKind | null>(null);
  const [all, setAll] = useState<Record<string, OwnerInfo[]>>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const base = getBackendUrl();
    const headers = getApiHeaders();
    try {
      const assigned = await fetchGlobals(base, headers, settings.key);
      setGlobals(assigned);
      if (admin) {
        const lists = await Promise.all(Object.keys(assigned).map(kind =>
          axios.get(`${base}${OWNERSHIP_API}/${kind}`, { headers }).then(r => [kind, r.data as OwnerInfo[]] as const)));
        setAll(Object.fromEntries(lists));
      }
    } catch (e) {
      setError(settingsError(e));
    }
    // Once per workspace: auth callbacks may be new on every render.
  }, [settings.key, admin]);

  useEffect(() => { load(); }, [load]);

  const change = async (kind: string, ref: string, assign: boolean) => {
    setError('');
    const current = all[kind]?.find(item => item.ref === ref)?.assignedWorkspaceIds || [];
    const next = assign ? [...current, settings.id] : current.filter(id => id !== settings.id);
    try {
      await setAssignments(getBackendUrl(), getApiHeaders(), kind, ref, next);
      await load();
    } catch (e) {
      setError(settingsError(e));
    }
  };

  if (!globals) return error ? <p className="wsa-errors" role="alert">{error}</p> : null;
  return (
    <>
      <p className="wss-readonly">
        {admin
          ? t('workspaceSettings.global.adminLead', { defaultValue: 'Global objects are shared by several workspaces. Assign one to make it usable here; one still in use here cannot be removed.' })
          : t('workspaceSettings.global.lead', { defaultValue: 'Global objects this workspace may use. Only an administrator assigns or changes them.' })}
      </p>
      {error && <p className="wsa-errors" role="alert">{error}</p>}
      {Object.entries(globals).map(([kind, items]) => {
        const label = kindLabel(t as any, kind);
        const assignable = (all[kind] || []).filter(item => !items.some(i => i.ref === item.ref));
        return (
          <section key={kind} className="wss-section" data-testid={`global-${kind}`}>
            <div className="wss-section-head">
              <h2>{label} <small className="wss-readonly">{items.length}</small></h2>
              {admin && assignable.length > 0 && (
                <select className="wsa-input" value="" style={{ width: 240 }}
                  aria-label={t('workspaceSettings.global.assign', { defaultValue: 'Assign to this workspace' })}
                  onChange={e => e.target.value && change(kind, e.target.value, true)}>
                  <option value="">{t('workspaceSettings.global.assign', { defaultValue: 'Assign to this workspace' })}</option>
                  {assignable.map(item => <option key={item.ref} value={item.ref}>{item.name}</option>)}
                </select>
              )}
            </div>
            <ul className="wss-list">
              {items.length === 0 && <li className="wss-empty">{t('workspaceSettings.global.none', { defaultValue: 'None assigned.' })}</li>}
              {items.map(item => (
                <li key={item.ref}>
                  <span className="wss-grow">{item.name}</span>
                  {admin && (
                    <button type="button" className="wsa-btn is-icon" onClick={() => change(kind, item.ref, false)}
                      aria-label={t('workspaceSettings.global.remove', { defaultValue: 'Remove {{name}} from this workspace', name: item.name })}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
};

export default GlobalTab;
