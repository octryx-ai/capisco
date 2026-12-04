import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, SlidersHorizontal, RotateCcw, Plus, X } from 'lucide-react';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { getCurrentUserRoles } from '../../utils/textResolve';

export interface PreviewSimulationState {
  simulatedRole: string | null; // null = Actual signed-in user
  params: Record<string, string>;
}

interface PreviewSimulatorBarProps {
  availableRoles: string[];
  suggestedParams: string[];
  simulation: PreviewSimulationState;
  onChange: (next: PreviewSimulationState) => void;
}

let cachedServerRoles: string[] | null = null;
let rolesInFlight: Promise<string[]> | null = null;

const fetchServerRoles = (): Promise<string[]> => {
  if (cachedServerRoles) return Promise.resolve(cachedServerRoles);
  if (rolesInFlight) return rolesInFlight;
  rolesInFlight = fetch(`${getBackendUrl()}/api/roles`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  })
    .then((r) => (r.ok ? r.json() : []))
    .then((list: any[]) => {
      const names = (Array.isArray(list) ? list : [])
        .map((e) => (typeof e === 'string' ? e : e?.roleName || e?.name))
        .filter((v): v is string => Boolean(v && typeof v === 'string'))
        .sort((a, b) => a.localeCompare(b));
      cachedServerRoles = names;
      rolesInFlight = null;
      return names;
    })
    .catch(() => {
      rolesInFlight = null;
      return [];
    });
  return rolesInFlight;
};

/*
 * Enterprise Preview Role & Parameter Simulator:
 * Allows testing visibleRoles / visibleGroups RBAC rules and {{params.*}} bindings
 * live inside Preview mode without leaving the App Builder.
 */
export const PreviewSimulatorBar: React.FC<PreviewSimulatorBarProps> = ({
  availableRoles,
  suggestedParams,
  simulation,
  onChange
}) => {
  const { t } = useTranslation();
  const [newParamKey, setNewParamKey] = useState('');
  const [addingParam, setAddingParam] = useState(false);
  const [serverRoles, setServerRoles] = useState<string[]>(cachedServerRoles ?? []);
  const [draftParams, setDraftParams] = useState<Record<string, string>>(simulation.params);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerRoles().then((names) => {
      if (active) setServerRoles(names);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setDraftParams(simulation.params);
  }, [simulation.params]);

  useEffect(() => () => {
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
  }, []);

  const currentRoles = getCurrentUserRoles();
  const roles = Array.from(new Set([...availableRoles, ...serverRoles, ...currentRoles])).sort((a, b) =>
    a.localeCompare(b)
  );
  const paramKeys = Array.from(new Set([...suggestedParams, ...Object.keys(draftParams)]));
  const isSimulating = Boolean(simulation.simulatedRole) || Object.keys(simulation.params).some((k) => simulation.params[k] !== '');

  const commitParams = (nextParams: Record<string, string>) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    onChange({
      ...simulation,
      params: nextParams,
    });
  };

  const handleParamChange = (key: string, value: string) => {
    const next = { ...draftParams, [key]: value };
    setDraftParams(next);
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      onChange({ ...simulation, params: next });
    }, 450);
  };

  const handleRemoveParam = (key: string) => {
    const next = { ...draftParams };
    delete next[key];
    setDraftParams(next);
    commitParams(next);
  };

  const handleAddParam = () => {
    const clean = newParamKey.trim().replace(/[^A-Za-z0-9_-]/g, '');
    if (!clean) return;
    const next = { ...draftParams, [clean]: draftParams[clean] ?? '' };
    setDraftParams(next);
    commitParams(next);
    setNewParamKey('');
    setAddingParam(false);
  };

  return (
    <div className="ab-sim-bar" data-active={isSimulating || undefined}>
      <div className="ab-sim-group">
        <span className="ab-sim-label">
          <ShieldCheck size={13} />
          <span>{t('preview.simulateRole', { defaultValue: 'View as role' })}</span>
        </span>
        <select
          className="ab-sim-select"
          value={simulation.simulatedRole ?? ''}
          onChange={(e) => onChange({ ...simulation, simulatedRole: e.target.value || null })}
          aria-label={t('preview.simulateRole', { defaultValue: 'Simulate role' })}
        >
          <option value="">{t('preview.actualUser', { defaultValue: 'Actual signed-in user' })}</option>
          {roles.map((role) => (
            <option key={role} value={role}>{role}</option>
          ))}
        </select>
      </div>

      <span className="ab-toolbar-sep" aria-hidden="true" />

      <div className="ab-sim-group ab-sim-params">
        <span className="ab-sim-label">
          <SlidersHorizontal size={12} />
          <span>{t('preview.params', { defaultValue: 'Params' })}</span>
        </span>

        {paramKeys.map((key) => (
          <label key={key} className="ab-sim-param-chip">
            <span className="ab-sim-param-key">{key}=</span>
            <input
              type="text"
              className="ab-sim-param-input"
              value={draftParams[key] ?? ''}
              placeholder="value"
              onChange={(e) => handleParamChange(key, e.target.value)}
              onBlur={() => commitParams(draftParams)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitParams(draftParams);
              }}
            />
            {!suggestedParams.includes(key) && (
              <button
                type="button"
                className="ab-tree-act"
                onClick={() => handleRemoveParam(key)}
                aria-label={`Remove ${key}`}
              >
                <X size={10} />
              </button>
            )}
          </label>
        ))}

        {addingParam ? (
          <span className="ab-sim-param-chip">
            <input
              type="text"
              className="ab-sim-param-input"
              value={newParamKey}
              autoFocus
              placeholder="paramName"
              onChange={(e) => setNewParamKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddParam();
                if (e.key === 'Escape') { setAddingParam(false); setNewParamKey(''); }
              }}
              onBlur={() => { if (!newParamKey.trim()) setAddingParam(false); }}
            />
            <button type="button" className="ab-tree-act" onClick={handleAddParam} aria-label="Add param">
              <Plus size={11} />
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="ab-crumb-act"
            onClick={() => setAddingParam(true)}
            title={t('preview.addParam', { defaultValue: 'Inject simulated {{params.*}} value' })}
          >
            <Plus size={11} />
            <span>{t('preview.addParamShort', { defaultValue: 'Param' })}</span>
          </button>
        )}
      </div>

      {isSimulating && (
        <button
          type="button"
          className="ab-crumb-act"
          onClick={() => onChange({ simulatedRole: null, params: {} })}
          title={t('preview.resetSimulation', { defaultValue: 'Reset simulation' })}
        >
          <RotateCcw size={11} />
          <span>{t('common.reset', { defaultValue: 'Reset' })}</span>
        </button>
      )}
    </div>
  );
};

export default PreviewSimulatorBar;
