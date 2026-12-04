import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Configuration of a "tenantPropertyNode": tenant (DATA_ID) or alias, property, set / clear / explicitly empty, and the
 * value, each may be a ${...} placeholder. The server re-checks everything as tenant management does and runs it only for an ADMIN.
 */
export default function TenantPropertyEditor({ configuration, onChange }) {
  const { t } = useTranslation();
  const c = configuration || {};
  const set = (key, value) => onChange({ ...c, [key]: value });
  const allowed = Array.isArray(c.allowedProperties) ? c.allowedProperties.join(', ') : '';
  return (
    <div className="space-y-3">
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.targetType', 'Target')}
        <select className="w-full p-2 border rounded" value={c.targetType || 'tenant'} onChange={e => set('targetType', e.target.value)}>
          <option value="tenant">{t('componentProps.workflow.tenantProperty.targetTenant', 'Tenant (DATA_ID)')}</option>
          <option value="alias">{t('componentProps.workflow.tenantProperty.targetAlias', 'Alias (key)')}</option>
        </select>
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.target', 'DATA_ID or alias key (${…} allowed)')}
        <input className="w-full p-2 border rounded font-mono text-xs" value={c.target || ''} onChange={e => set('target', e.target.value)} />
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.property', 'Property key (${…} allowed)')}
        <input className="w-full p-2 border rounded font-mono text-xs" value={c.property || ''} onChange={e => set('property', e.target.value)} />
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.allowed', 'Allowed property keys (comma separated; empty = any)')}
        <input
          className="w-full p-2 border rounded font-mono text-xs"
          value={allowed}
          onChange={e =>
            set(
              'allowedProperties',
              e.target.value
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
            )
          }
        />
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.operation', 'Operation (${…} allowed)')}
        <input
          className="w-full p-2 border rounded font-mono text-xs"
          list="tenant-property-operations"
          value={c.operation || 'set'}
          onChange={e => set('operation', e.target.value)}
        />
        <datalist id="tenant-property-operations">
          <option value="set">{t('componentProps.workflow.tenantProperty.opSet', 'set a value')}</option>
          <option value="clear">{t('componentProps.workflow.tenantProperty.opClear', 'clear (inherit again)')}</option>
          <option value="empty">{t('componentProps.workflow.tenantProperty.opEmpty', 'explicitly empty (stops inheritance)')}</option>
        </datalist>
      </label>
      <label className="block text-xs">
        {t('componentProps.workflow.tenantProperty.value', 'Value for set (${…} allowed)')}
        <input className="w-full p-2 border rounded font-mono text-xs" value={c.value || ''} onChange={e => set('value', e.target.value)} />
      </label>
      <p className="text-xs text-gray-600">
        {t(
          'componentProps.workflow.tenantProperty.hint',
          'Runs only for an administrator; checked and audited like tenant management. A dry run checks and writes nothing.'
        )}
      </p>
    </div>
  );
}
