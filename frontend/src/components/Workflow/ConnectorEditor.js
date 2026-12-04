import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

/**
 * Configuration of a connector node: pick an operation of a registered connector
 * (GET /api/connectors, ADMIN; grouped per connector) and fill its declared parameters; values
 * may be ${...} placeholders. When a workflow already references an operation that is not
 * registered locally (for example from another environment), the stored operation, targetRef
 * and parameter entries stay visible and editable instead of disappearing.
 */
export default function ConnectorEditor({ configuration, onChange }) {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [operations, setOperations] = useState([]);
  const [targets, setTargets] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [newParamKey, setNewParamKey] = useState('');
  const [newParamValue, setNewParamValue] = useState('');

  useEffect(() => {
    let alive = true;
    axios.get(`${getBackendUrl()}/api/connectors`, { headers: getApiHeaders() })
      .then(r => {
        if (!alive) return;
        setOperations(Array.isArray(r.data?.operations) ? r.data.operations : []);
        setTargets(Array.isArray(r.data?.targets) ? r.data.targets : []);
        setLoaded(true);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [getBackendUrl, getApiHeaders]);

  // One group per registered connector, so the same operation name of two services stays apart.
  const groups = targets.filter(target => operations.some(o => o.targetRef === target.targetRef));
  const broken = targets.filter(target => target.problem);
  const chosen = operations.find(o => o.id === configuration.operation);
  const params = configuration.params || {};
  const declaredParamNames = new Set((chosen?.params || []).map(p => p.name));
  const extraParams = Object.entries(params).filter(([name]) => !declaredParamNames.has(name));
  const hasStoredUnlistedOp = Boolean(configuration.operation && !chosen);

  const choose = id => {
    const op = operations.find(o => o.id === id);
    if (op) {
      onChange({ ...configuration, operation: id, targetRef: op.targetRef || '', params: {} });
    } else {
      onChange({ ...configuration, operation: id });
    }
  };
  const setParam = (name, value) => onChange({ ...configuration, params: { ...params, [name]: value } });
  const removeParam = (name) => {
    const next = { ...params };
    delete next[name];
    onChange({ ...configuration, params: next });
  };
  const addParam = () => {
    const key = newParamKey.trim();
    if (!key) return;
    onChange({ ...configuration, params: { ...params, [key]: newParamValue } });
    setNewParamKey('');
    setNewParamValue('');
  };

  return (
    <div className="space-y-3">
      {failed && (
        <p className="text-xs text-red-600 dark:text-red-400">
          {t('componentProps.workflow.connector.unavailable', 'Connector catalogue could not be loaded (administrators only).')}
        </p>
      )}

      {operations.length > 0 && (
        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
          {t('componentProps.workflow.connector.operation', 'Operation')}
          <select
            className="input w-full mt-1"
            value={configuration.operation || ''}
            onChange={e => choose(e.target.value)}
          >
            <option value="">{t('componentProps.workflow.connector.choose', 'Choose')}</option>
            {hasStoredUnlistedOp && (
              <option value={configuration.operation}>{configuration.operation}</option>
            )}
            {groups.map(target => (
              <optgroup key={target.targetRef} label={target.label}>
                {operations.filter(o => o.targetRef === target.targetRef)
                  .map(o => <option key={o.id} value={o.id}>{o.label} ({o.kind})</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      )}

      {(!chosen) && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
            {t('componentProps.workflow.connector.operation', 'Operation')}
            <input
              type="text"
              className="input w-full mt-1 font-mono text-xs"
              value={configuration.operation || ''}
              onChange={e => onChange({ ...configuration, operation: e.target.value })}
              placeholder="connector.service.operation"
            />
          </label>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
            Target
            <input
              type="text"
              className="input w-full mt-1 font-mono text-xs"
              value={configuration.targetRef || ''}
              onChange={e => onChange({ ...configuration, targetRef: e.target.value })}
              placeholder="service-ref"
            />
          </label>
        </div>
      )}

      {loaded && !operations.length && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t('componentProps.workflow.connector.none', 'No connectors registered yet – add one under System → Connections → Integrations.')}
        </p>
      )}
      {broken.map(target => (
        <p key={target.targetRef} className="text-xs text-amber-700 dark:text-amber-300">
          {t('componentProps.workflow.connector.problem', 'Not usable')}: {target.label} – {target.problem}
        </p>
      ))}
      {chosen && <p className="text-xs font-mono text-gray-500 dark:text-gray-400">{chosen.id} · {chosen.targetRef}</p>}

      {chosen?.params?.map(p => (
        <label key={p.name} className="block text-xs font-medium text-gray-700 dark:text-gray-300">
          {p.label}{p.required ? ' *' : ''}
          <input
            className="input w-full mt-1 text-xs font-mono"
            value={params[p.name] || ''}
            onChange={e => setParam(p.name, e.target.value)}
          />
        </label>
      ))}

      {(extraParams.length > 0 || !chosen) && (
        <div className="space-y-2 pt-1 border-t border-gray-200 dark:border-gray-700">
          <div className="text-xs font-medium text-gray-700 dark:text-gray-300">Parameters</div>
          {extraParams.map(([name, val]) => (
            <div key={name} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-gray-600 dark:text-gray-300 truncate">{name}</span>
                <button
                  type="button"
                  onClick={() => removeParam(name)}
                  className="btn-icon-danger"
                  title={t('common.delete', 'Delete')}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <input
                type="text"
                className="input w-full text-xs font-mono"
                value={val ?? ''}
                onChange={e => setParam(name, e.target.value)}
              />
            </div>
          ))}
          <div className="flex items-center gap-1 pt-1">
            <input
              type="text"
              className="input w-1/3 text-xs font-mono"
              placeholder="key"
              value={newParamKey}
              onChange={e => setNewParamKey(e.target.value)}
            />
            <input
              type="text"
              className="input flex-1 text-xs font-mono"
              placeholder="${input.value}"
              value={newParamValue}
              onChange={e => setNewParamValue(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addParam(); } }}
            />
            <button
              type="button"
              onClick={addParam}
              disabled={!newParamKey.trim()}
              className="btn-secondary btn-sm"
              title="Add"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>
      )}

      {chosen?.kind === 'READ' && (
        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
          {t('componentProps.workflow.connector.limit', 'Maximum rows')}
          <input
            type="number"
            min={1}
            max={5000}
            className="input w-full mt-1 text-sm"
            value={configuration.limit ?? 1000}
            onChange={e => onChange({ ...configuration, limit: Number(e.target.value) || 1000 })}
          />
        </label>
      )}
    </div>
  );
}
