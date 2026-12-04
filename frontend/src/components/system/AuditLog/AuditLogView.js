import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import { RefreshCw, ChevronLeft, ChevronRight, ScrollText } from 'lucide-react';

const ENTITY_TYPES = [
  '', 'WORKFLOW', 'APPBUILDER_PAGE', 'THEME', 'TEMPLATE', 'DATASOURCE', 'ACTION_BUTTON'
];

const ACTION_COLORS = {
  CREATE: 'bg-green-100 text-green-800',
  UPDATE: 'bg-blue-100 text-blue-800',
  DELETE: 'bg-red-100 text-red-800',
  RESTORE: 'bg-amber-100 text-amber-800',
  ACTIVATE: 'bg-gray-100 text-gray-800'
};

/** The administrator audit trail reads recorded changes from the hash-chained audit endpoint. The technical access log records endpoint calls separately. */
const AuditLogView = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [size] = useState(50);
  const [entityType, setEntityType] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), size: String(size) });
      if (entityType) params.set('entityType', entityType);
      if (username.trim()) params.set('username', username.trim());
      const resp = await fetch(`${getBackendUrl()}/api/audit-logs?${params}`, {
        headers: getApiHeaders()
      });
      if (!resp.ok) {
        throw new Error(`Status ${resp.status}`);
      }
      const data = await resp.json();
      setEntries(Array.isArray(data.content) ? data.content : []);
      setTotal(Number(data.totalElements) || 0);
    } catch (e) {
      setError(t('app.audit.loadFailed', {
        defaultValue: 'The audit log could not be loaded (does it need the ADMIN right?).'
      }));
      setEntries([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [getBackendUrl, getApiHeaders, page, size, entityType, username]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / size));
  const formatTs = (ts) => {
    if (!ts) return '';
    try { return new Date(ts).toLocaleString(); } catch (e) { return String(ts); }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ScrollText size={22} className="text-gray-700" />
          <h1 className="text-2xl font-semibold text-gray-900">
            {t('audit.trailTitle', { defaultValue: 'Audit trail — who changed what' })}
          </h1>
        </div>
        {/* The sentence that ends the confusion: there are two logs, and
            this one is the audit trail. Without it you inspect one of the two
            and do not know the other exists. */}
        <p className="mt-1 text-sm text-gray-500">
          {t('audit.trailSubtitle', {
            defaultValue: 'Changes to workflows, pages, themes, templates and data sources, '
              + 'chained by hash so the record can be verified. This is not the technical access '
              + 'log of endpoint calls, which is kept separately.'
          })}
        </p>
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            {t('app.audit.entityType', { defaultValue: 'Object type' })}
          </label>
          <select
            value={entityType}
            onChange={(e) => { setPage(0); setEntityType(e.target.value); }}
            className="input input-sm"
          >
            {ENTITY_TYPES.map(entityTypeOption => (
              <option key={entityTypeOption || 'all'} value={entityTypeOption}>
                {entityTypeOption || t('app.audit.allEntityTypes', { defaultValue: 'All' })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">{t('app.audit.user', { defaultValue: "User" })}</label>
          <input
            type="text"
            value={username}
            placeholder={t('app.audit.user', { defaultValue: 'User' })}
            onChange={(e) => { setPage(0); setUsername(e.target.value); }}
            className="input input-sm"
          />
        </div>
        <button
          onClick={load}
          className="btn-secondary btn-sm gap-1"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {t('widget.refresh', { defaultValue: "Refresh" })}
        </button>
        <span className="text-sm text-gray-500 dark:text-gray-400 ml-auto">
          {t('audit.entryCount', { defaultValue: '{{count}} entries', count: total })}
        </span>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded">{error}</div>
      )}

      <div className="overflow-x-auto bg-white border border-gray-200 rounded-md">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left font-medium text-gray-600">{t('widget.pointInTime', { defaultValue: "Point in time" })}</th>
              <th className="px-4 py-2 text-left font-medium text-gray-600">{t('app.audit.user', { defaultValue: "User" })}</th>
              <th className="px-4 py-2 text-left font-medium text-gray-600">
                {t('app.audit.action', { defaultValue: 'Action' })}
              </th>
              <th className="px-4 py-2 text-left font-medium text-gray-600">
                {t('app.audit.type', { defaultValue: 'Type' })}
              </th>
              <th className="px-4 py-2 text-left font-medium text-gray-600">ID</th>
              <th className="px-4 py-2 text-left font-medium text-gray-600">
                {t('app.audit.details', { defaultValue: 'Details' })}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-gray-50">
                <td className="px-4 py-2 whitespace-nowrap text-gray-700">{formatTs(entry.timestamp)}</td>
                <td className="px-4 py-2 text-gray-900">{entry.username}</td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_COLORS[entry.action] || 'bg-gray-100 text-gray-700'}`}>
                    {entry.action}
                  </span>
                </td>
                <td className="px-4 py-2 text-gray-700">{entry.entityType}</td>
                <td className="px-4 py-2 text-gray-500 dark:text-gray-400">{entry.entityId}</td>
                <td className="px-4 py-2 text-gray-700 max-w-xl truncate" title={entry.details}>{entry.details}</td>
              </tr>
            ))}
            {entries.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="px-4 py-2 text-center text-gray-500">{t('widget.noEntries', { defaultValue: "No entries" })}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {t('app.pageOf', { defaultValue: 'Page {{page}} of {{pages}}', page: page + 1, pages: totalPages })}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page === 0}
            onClick={() => setPage(p => Math.max(0, p - 1))}
            className="btn-secondary btn-sm gap-1"
          >
            <ChevronLeft size={14} /> {t('app.previous', { defaultValue: "Previous" })}
          </button>
          <button
            disabled={page + 1 >= totalPages}
            onClick={() => setPage(p => p + 1)}
            className="btn-secondary btn-sm gap-1"
          >
            {t('app.next', { defaultValue: "Next" })} <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuditLogView;
