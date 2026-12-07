import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Timer, Plus, History, Archive } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PolicyEditor } from './PolicyEditor';
import { duration, serviceTargetsApi } from './serviceTargetsApi';
import type { PolicyDefinition, PolicyView, VersionView } from './serviceTargetsApi';
import './serviceTargets.css';

const NEW_POLICY: PolicyDefinition = { calendar: null, targets: [
  { key: 'response', label: 'First response', minutes: 60, warnPercent: 75, onReopen: 'KEEP' },
  { key: 'resolution', label: 'Resolution', minutes: 480, warnPercent: 80, onReopen: 'CONTINUE' }
] };

/**
 * Service target policies of a workspace in its settings: what each policy promises, in which calendar, and every
 * version with its note. Workflows start the clocks of a policy with the node "Service targets".
 */
const ServiceTargetPoliciesSection: React.FC<{ workspaceKey: string }> = ({ workspaceKey }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const api = useMemo(() => serviceTargetsApi(getBackendUrl(), getApiHeaders()), [workspaceKey]);
  const [policies, setPolicies] = useState<PolicyView[] | null>(null);
  const [calendars, setCalendars] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ name: string; definition: PolicyDefinition; isNew: boolean } | null>(null);
  const [versions, setVersions] = useState<{ name: string; list: VersionView[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.list(workspaceKey).then(setPolicies).catch(() => setPolicies([]));
  }, [api, workspaceKey]);
  useEffect(() => {
    load();
    api.calendars().then(list => setCalendars(list.filter(c => c.active).map(c => c.name))).catch(() => setCalendars([]));
  }, [api, load]);

  const save = (name: string, definition: PolicyDefinition, note: string) => {
    setBusy(true);
    setError(null);
    api.save(workspaceKey, name, definition, note)
      .then(() => {
        setEditing(null);
        load();
      })
      .catch(e => setError(String(e?.response?.data?.error || t('serviceTargets.saveFailed', { defaultValue: 'Could not save.' }))))
      .finally(() => setBusy(false));
  };
  const showVersions = (name: string) => {
    if (versions?.name === name) setVersions(null);
    else api.versions(workspaceKey, name).then(list => setVersions({ name, list })).catch(() => setVersions(null));
  };
  const summary = (d: PolicyDefinition) => d.targets.map(x => `${x.label} ${duration(x.minutes)}`).join(' · ')
    + ` · ${d.calendar || t('serviceTargets.everyMinute', { defaultValue: 'every minute (24/7)' })}`;

  return (
    <section className="wss-section" data-testid="content-service-targets">
      <div className="wss-section-head">
        <h2>{t('serviceTargets.title', { defaultValue: 'Service targets' })}</h2>
        {!editing && (
          <button type="button" className="wsa-btn" onClick={() => setEditing({ name: '', definition: NEW_POLICY, isNew: true })}>
            <Plus size={14} aria-hidden="true" /> {t('serviceTargets.new', { defaultValue: 'New policy' })}
          </button>
        )}
      </div>
      {editing && (
        <PolicyEditor name={editing.name} isNew={editing.isNew} definition={editing.definition} calendars={calendars}
          busy={busy} error={error} onSave={save} onCancel={() => { setEditing(null); setError(null); }} />
      )}
      <ul className="wss-list">
        {policies && policies.length === 0 && (
          <li className="wss-empty">{t('serviceTargets.none', { defaultValue: 'No policies yet. A policy says how fast the team answers and solves.' })}</li>
        )}
        {(policies || []).map(p => (
          <React.Fragment key={p.id}>
            <li className={p.active ? undefined : 'stp-retired'}>
              <Timer size={13} aria-hidden="true" />
              <button type="button" className="stp-link wss-grow" onClick={() => setEditing({ name: p.name, definition: p.definition, isNew: false })}>
                {p.name} <small className="wss-readonly">v{p.version} · {summary(p.definition)}</small>
              </button>
              <button type="button" className="cx-btn cx-btn--icon" aria-label={t('serviceTargets.versions', { defaultValue: 'Versions' })}
                onClick={() => showVersions(p.name)}>
                <History size={13} aria-hidden="true" />
              </button>
              {p.active && (
                <button type="button" className="cx-btn cx-btn--icon" aria-label={t('serviceTargets.retire', { defaultValue: 'Retire policy' })}
                  onClick={() => api.retire(workspaceKey, p.name).then(load)}>
                  <Archive size={13} aria-hidden="true" />
                </button>
              )}
            </li>
            {versions?.name === p.name && versions.list.map(v => (
              <li key={v.version} className="wss-sub">
                v{v.version} · {summary(v.definition)}{v.note ? ` · ${v.note}` : ''}
                <small className="wss-readonly">{v.by || '-'} · {new Date(v.at).toLocaleString()}</small>
              </li>
            ))}
          </React.Fragment>
        ))}
      </ul>
    </section>
  );
};

export default ServiceTargetPoliciesSection;
