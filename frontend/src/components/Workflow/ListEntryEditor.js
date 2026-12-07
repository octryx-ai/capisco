import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * Settings of the "List entry" node (ListEntryNodeService): operation, list (stored by its unique identifier, which is
 * the same in every installation), a value per column, how to find the entry to change, tenant and validity.
 */
export default function ListEntryEditor({ configuration, onChange, translate }) {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const cfg = configuration || {};
  const set = patch => onChange({ ...cfg, ...patch });
  const [lists, setLists] = useState([]);
  const [columns, setColumns] = useState([]);
  const operation = cfg.operation || 'create';
  const chosen = lists.find(l => [String(l.id), l.uniqueIdentifier, l.name].includes(String(cfg.list || '')));

  useEffect(() => {
    fetch(`${getBackendUrl()}/api/list-manager/definitions?size=200`, { headers: getApiHeaders() })
      .then(r => (r.ok ? r.json() : { content: [] }))
      .then(page => setLists(page.content || []))
      .catch(() => setLists([]));
  }, []);
  useEffect(() => {
    if (!chosen) { setColumns([]); return; }
    fetch(`${getBackendUrl()}/api/list-manager/definitions/${chosen.id}/columns`, { headers: getApiHeaders() })
      .then(r => (r.ok ? r.json() : []))
      .then(cols => setColumns([...(cols || [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))))
      .catch(() => setColumns([]));
  }, [chosen?.id]);

  const values = cfg.values && typeof cfg.values === 'object' ? cfg.values : {};
  const field = (id, label, input, help) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={id}>{label}</label>
      {input}
      {help && <div className="text-xs text-gray-500 mt-1">{help}</div>}
    </div>
  );
  const text = (key, placeholder) => (
    <input id={`le-${key}`} type="text" className="input w-full" placeholder={placeholder}
      value={cfg[key] ?? ''} onChange={e => set({ [key]: e.target.value })} />
  );

  return (
    <div className="space-y-3">
      {field('le-operation', t('componentProps.workflow.listEntry.operation', 'Operation'),
        <select id="le-operation" className="input w-full" value={operation} onChange={e => set({ operation: e.target.value })}>
          <option value="create">{t('componentProps.workflow.listEntry.opCreate', 'Add an entry (or change the active one with the same value)')}</option>
          <option value="update">{t('componentProps.workflow.listEntry.opUpdate', 'Change an entry')}</option>
          <option value="end">{t('componentProps.workflow.listEntry.opEnd', 'End an entry (expired, valid until today)')}</option>
        </select>)}

      {field('le-list', t('componentProps.workflow.listEntry.list', 'List') + ' *',
        <select id="le-list" className="input w-full" value={chosen ? chosen.uniqueIdentifier || String(chosen.id) : cfg.list || ''}
          onChange={e => set({ list: e.target.value })}>
          <option value="">{t('componentProps.workflow.editor.choose', 'Choose...')}</option>
          {lists.map(l => <option key={l.id} value={l.uniqueIdentifier || String(l.id)}>{l.name}</option>)}
          {cfg.list && !chosen && <option value={cfg.list}>{cfg.list}</option>}
        </select>,
        t('componentProps.workflow.listEntry.list.help', 'Only lists released to you. The run writes as the person it acts for, in their tenants.'))}

      {operation !== 'end' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('componentProps.workflow.listEntry.values', 'Values')}</label>
          {columns.length === 0 && (
            <div className="text-xs text-gray-500">{t('componentProps.workflow.listEntry.values.none', 'Choose a list to fill in its columns.')}</div>
          )}
          {columns.map(c => (
            <div key={c.id} className="grid gap-1 mb-1 items-center" style={{ gridTemplateColumns: '40% 1fr' }}>
              <label className="text-xs text-gray-700" htmlFor={`le-col-${c.columnName}`}>
                {c.columnName}{c.mappingField === 'entry_id' ? '' : c.isRequired ? ' *' : ''}
              </label>
              <input id={`le-col-${c.columnName}`} className="input"
                placeholder={c.mappingField === 'entry_id' ? t('componentProps.workflow.listEntry.autoNumber', 'next number when empty') : '${...}'} value={values[c.columnName] ?? ''}
                onChange={e => set({ values: { ...values, [c.columnName]: e.target.value } })} />
            </div>
          ))}
          <div className="text-xs text-gray-500 mt-1">
            {t('componentProps.workflow.listEntry.values.help', 'Values may use ${...} placeholders. On change, empty fields keep their value.')}
          </div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {operation === 'create'
            ? t('componentProps.workflow.listEntry.match.create', 'Change instead of adding when an active entry holds (optional)')
            : t('componentProps.workflow.listEntry.match', 'Which entry') + ' *'}
        </label>
        <div className="grid gap-1" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <select aria-label={t('componentProps.workflow.listEntry.matchColumn', 'Column')} className="input" value={cfg.matchColumn || ''}
            onChange={e => set({ matchColumn: e.target.value })}>
            <option value="">{t('componentProps.workflow.listEntry.matchColumn', 'Column')}</option>
            {columns.map(c => <option key={c.id} value={c.columnName}>{c.columnName}</option>)}
            {cfg.matchColumn && !columns.some(c => c.columnName === cfg.matchColumn) && <option value={cfg.matchColumn}>{cfg.matchColumn}</option>}
          </select>
          <input aria-label={t('componentProps.workflow.listEntry.matchValue', 'Value')} className="input" placeholder="${customer_id}"
            value={cfg.matchValue ?? ''} onChange={e => set({ matchValue: e.target.value })} />
        </div>
        {operation !== 'create' && (
          <div className="mt-1">{text('entryId', t('componentProps.workflow.listEntry.entryId', 'or the entry id, e.g. ${found.data.0.id}'))}</div>
        )}
      </div>

      {field('le-tenant', t('componentProps.workflow.listEntry.tenant', 'Tenant id (optional)'), text('tenant', '${input.tenant_id}'),
        t('componentProps.workflow.listEntry.tenant.help', 'Empty: the tenant of the person the run acts for.'))}
      {operation !== 'end' && (
        <div className="grid grid-cols-2 gap-2">
          {field('le-fromDate', t('componentProps.workflow.listEntry.fromDate', 'Valid from'), text('fromDate', 'yyyy-MM-dd'))}
          {field('le-toDate', t('componentProps.workflow.listEntry.toDate', 'Valid until'), text('toDate', 'yyyy-MM-dd'))}
        </div>
      )}
    </div>
  );
}
