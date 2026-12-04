import React from 'react';
import { useTranslation } from 'react-i18next';
import { propertyOptions, useTenantKeyProperties } from '../system/Tenants/tenantKeyProperties';

/**
 * Configuration of a "listEntryNode": create, change or end one entry of a List Management list for one tenant, every
 * field may be a ${...} placeholder. The server re-checks everything as List Management does and runs it as the flow's user.
 */
export default function ListEntryEditor({ configuration, onChange }) {
  const { t } = useTranslation();
  const c = configuration || {};
  const set = (key, value) => onChange({ ...c, [key]: value });
  const keyProperties = useTenantKeyProperties(c.tenantKey === 'PROPERTY');
  const field = (key, label, placeholder) => (
    <label className="block text-xs">
      {label}
      <input
        className="w-full p-2 border rounded font-mono text-xs"
        value={c[key] || ''}
        placeholder={placeholder || ''}
        onChange={e => set(key, e.target.value)}
      />
    </label>
  );
  const allowed = Array.isArray(c.allowedLists) ? c.allowedLists.join(', ') : '';
  return (
    <div className="space-y-3">
      <label className="block text-xs">
        {t('componentProps.workflow.listEntry.operation', 'Operation')}
        <select className="w-full p-2 border rounded" value={c.operation || 'create'} onChange={e => set('operation', e.target.value)}>
          <option value="create">{t('componentProps.workflow.listEntry.opCreate', 'create (an active entry with the same key is updated)')}</option>
          <option value="update">{t('componentProps.workflow.listEntry.opUpdate', 'update an existing entry')}</option>
          <option value="end">{t('componentProps.workflow.listEntry.opEnd', 'end (status expired, to-date today)')}</option>
        </select>
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.listEntry.list', 'List (id or unique identifier)')}
        <input className="w-full p-2 border rounded font-mono text-xs" value={c.list || ''} onChange={e => set('list', e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {field('tenant', t('componentProps.workflow.listEntry.tenant', 'Tenant (${…} allowed)'), '${input.tenant_id}')}
        <label className="block text-xs">
          {t('componentProps.workflow.listEntry.tenantKey', 'Tenant numbering')}
          <select className="w-full p-2 border rounded" value={c.tenantKey || 'PLATFORM_ID'} onChange={e => set('tenantKey', e.target.value)}>
            <option value="PLATFORM_ID">{t('componentProps.workflow.listEntry.tenantKeyPlatform', 'Platform tenant ID')}</option>
            <option value="DATA_ID">{t('componentProps.workflow.listEntry.tenantKeyData', 'Tenant data ID')}</option>
            <option value="PROPERTY">{t('componentProps.workflow.listEntry.tenantKeyProperty', 'Tenant property…')}</option>
          </select>
        </label>
      </div>
      {c.tenantKey === 'PROPERTY' && (
        <label className="block text-xs">
          {t('componentProps.workflow.listEntry.tenantKeyPropertyName', 'Tenant property whose value the tenant field holds')}
          <select className="w-full p-2 border rounded" value={c.tenantKeyProperty || ''} onChange={e => set('tenantKeyProperty', e.target.value)}>
            <option value="">{t('componentProps.workflow.listEntry.tenantKeyPropertyChoose', 'Choose a tenant property')}</option>
            {propertyOptions(keyProperties, c.tenantKeyProperty, t('componentProps.workflow.listEntry.tenantKeyPropertyUnknown', 'not defined')).map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        {field('key', t('componentProps.workflow.listEntry.key', 'Key'))}
        {field('keyType', t('componentProps.workflow.listEntry.keyType', 'Key type'), 'category')}
        {field('level', t('componentProps.workflow.listEntry.level', 'Level (H, M, L, N)'), 'H')}
        {field('tags', t('componentProps.workflow.listEntry.tags', 'Tags (separated by |, added to existing ones)'))}
        {field('fromDate', t('componentProps.workflow.listEntry.fromDate', 'Valid from (yyyy-MM-dd)'))}
        {field('toDate', t('componentProps.workflow.listEntry.toDate', 'Valid until (yyyy-MM-dd)'))}
      </div>
      {field('entryId', t('componentProps.workflow.listEntry.entryId', 'Entry id (optional; otherwise found by key and key type)'))}
      <label className="block text-xs">
        {t('componentProps.workflow.listEntry.allowed', 'Allowed lists (comma separated; empty = any)')}
        <input
          className="w-full p-2 border rounded font-mono text-xs"
          value={allowed}
          onChange={e =>
            set(
              'allowedLists',
              e.target.value
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
            )
          }
        />
      </label>
      <p className="text-xs text-gray-600">
        {t(
          'componentProps.workflow.listEntry.hint',
          'Runs as the user of the flow, within their tenants, checked and audited like List Management. A dry run checks and writes nothing.'
        )}
      </p>
    </div>
  );
}
