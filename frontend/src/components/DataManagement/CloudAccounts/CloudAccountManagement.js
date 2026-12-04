import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { Plus, Edit, Trash2, X as XIcon, Cloud, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { DialogShell, PageHeader } from '../../ui';

/** DynamoDB can use a shared cloud account, with the default credential chain in deployments. The API returns only whether a secret exists. */
const CloudAccountManagement = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${getBackendUrl()}/api/cloud-accounts`, { headers: getApiHeaders() });
      setAccounts(Array.isArray(res.data) ? res.data : []);
      setError(null);
    } catch (e) {
      setError(t('cloud.loadFailed', { defaultValue: 'Loading the cloud accounts failed' }));
    }
    setLoading(false);
  }, [getBackendUrl, getApiHeaders, t]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!editing?.name?.trim()) return;
    try {
      if (editing.id) {
        await axios.put(`${getBackendUrl()}/api/cloud-accounts/${editing.id}`, editing, { headers: getApiHeaders() });
      } else {
        await axios.post(`${getBackendUrl()}/api/cloud-accounts`, editing, { headers: getApiHeaders() });
      }
      setEditing(null);
      await load();
    } catch (e) {
      setError(e.response?.data?.error || t('cloud.saveFailed', { defaultValue: 'Saving failed' }));
    }
  };

  const remove = async account => {
    try {
      await axios.delete(`${getBackendUrl()}/api/cloud-accounts/${account.id}`, { headers: getApiHeaders() });
      await load();
    } catch (e) {
      setError(t('cloud.deleteFailed', { defaultValue: 'Deleting failed' }));
    } finally {
      setConfirmDelete(null);
    }
  };

  const inputCls = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm';
  const labelCls = 'block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Data Management"
        title={t('cloud.title', { defaultValue: 'Cloud accounts' })}
        description={t('cloud.subtitle', {
          defaultValue:
            'One place for AWS credentials, used by DynamoDB data sources and SQS workflow connections. Deployments should use the default chain (IRSA); static keys are for local testing.'
        })}
      >
        <button
          onClick={() => setEditing({ name: '', description: '', region: '', authMode: 'DEFAULT_CHAIN', accessKeyId: '', secretKey: '' })}
          className="btn-primary btn-sm inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0"
        >
          <Plus size={14} /> {t('cloud.newAccount', { defaultValue: 'New account' })}
        </button>
      </PageHeader>

      {error && (
        <div
          className="rounded border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 p-3 text-sm flex
          justify-between items-start"
        >
          <span>{String(error)}</span>
          <button onClick={() => setError(null)} className="btn-icon-danger ml-4">
            <XIcon size={16} />
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded border" style={{ borderColor: 'var(--apb-border)', background: 'var(--apb-surface)' }}>
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead style={{ background: 'var(--apb-surface-sunken)' }}>
            <tr>
              <th
                scope="col"
                className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
              >
                {t('cloud.colName', { defaultValue: 'Name' })}
              </th>
              <th
                scope="col"
                className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
              >
                {t('cloud.colAuth', { defaultValue: 'Authentication' })}
              </th>
              <th
                scope="col"
                className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
              >
                {t('cloud.colRegion', { defaultValue: 'Region' })}
              </th>
              <th
                scope="col"
                className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
              >
                {t('cloud.colUpdated', { defaultValue: 'Updated' })}
              </th>
              <th className="relative px-4 py-2 w-24" style={{ borderBottom: '1px solid var(--apb-border)' }}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {loading ? (
              <tr>
                <td colSpan={5} className="text-center p-4 text-gray-500 dark:text-gray-400">
                  {t('cloud.loading', { defaultValue: 'Loading...' })}
                </td>
              </tr>
            ) : accounts.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center p-6 text-gray-500 dark:text-gray-400">
                  {t('cloud.empty', { defaultValue: 'No cloud accounts yet.' })}
                </td>
              </tr>
            ) : (
              accounts.map(a => (
                <tr key={a.id}>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Cloud size={15} className="text-blue-600" />
                      <span className="text-sm font-medium text-gray-900">{a.name}</span>
                      <span className="text-[11px] uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 dark:text-gray-400">{a.provider}</span>
                    </div>
                    {a.description && <div className="text-xs text-gray-500 dark:text-gray-400 ml-6">{a.description}</div>}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm">
                    {a.authMode === 'STATIC' ? (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <KeyRound size={13} />
                        {t('cloud.authStatic', { defaultValue: 'Static keys' })}
                        {a.accessKeyId ? ` (${a.accessKeyId.slice(0, 4)}…)` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-green-700">
                        <ShieldCheck size={13} />
                        {t('cloud.authDefault', { defaultValue: 'Default chain (IRSA)' })}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-600">{a.region || '—'}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {a.updatedAt ? new Date(a.updatedAt).toLocaleDateString() : ''}
                    {a.updatedBy ? ` · ${a.updatedBy}` : ''}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex justify-end space-x-2">
                      <button onClick={() => setEditing({ ...a, secretKey: '' })} className="btn-icon" title={t('common.edit', { defaultValue: 'Edit' })}>
                        <Edit size={16} />
                      </button>
                      <button onClick={() => setConfirmDelete(a)} className="btn-icon-danger" title={t('common.delete', { defaultValue: 'Delete' })}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Editor-Dialog */}
      {editing && (
        <DialogShell onClose={() => setEditing(null)} width="32rem" labelledBy="cloudaccountmanagement-dialog-title">
          <div className="p-6">
            <h2 id="cloudaccountmanagement-dialog-title" className="text-base font-semibold text-gray-900 mb-4">
              {editing.id
                ? t('cloud.editTitle', { defaultValue: 'Edit account: {{name}}', name: editing.name })
                : t('cloud.newAccount', { defaultValue: 'New account' })}
            </h2>
            <label className={labelCls}>{t('cloud.colName', { defaultValue: 'Name' })} *</label>
            <input autoFocus value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} className={`${inputCls} mb-3`} />
            <label className={labelCls}>{t('cloud.description', { defaultValue: 'Description' })}</label>
            <input value={editing.description || ''} onChange={e => setEditing({ ...editing, description: e.target.value })} className={`${inputCls} mb-3`} />
            <label className={labelCls}>{t('cloud.colRegion', { defaultValue: 'Region' })}</label>
            <input
              value={editing.region || ''}
              placeholder="us-east-1"
              onChange={e => setEditing({ ...editing, region: e.target.value })}
              className={`${inputCls} mb-4`}
            />

            <label className={labelCls}>{t('cloud.colAuth', { defaultValue: 'Authentication' })}</label>
            <div className="space-y-2 mb-4">
              <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="radio"
                  name="authMode"
                  className="mt-1"
                  checked={editing.authMode !== 'STATIC'}
                  onChange={() => setEditing({ ...editing, authMode: 'DEFAULT_CHAIN' })}
                />
                <span>
                  <span className="font-medium">{t('cloud.authDefault', { defaultValue: 'Default chain (IRSA)' })}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {t('cloud.authDefaultHelp', {
                      defaultValue:
                        'No stored keys. In the cluster the IRSA service-account role is used, locally the AWS profile/environment. Recommended for deployments.'
                    })}
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="radio"
                  name="authMode"
                  className="mt-1"
                  checked={editing.authMode === 'STATIC'}
                  onChange={() => setEditing({ ...editing, authMode: 'STATIC' })}
                />
                <span>
                  <span className="font-medium">{t('cloud.authStatic', { defaultValue: 'Static keys' })}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {t('cloud.authStaticHelp', { defaultValue: 'Access Key + Secret, stored encrypted. For local testing only — rotate keys after testing.' })}
                  </span>
                </span>
              </label>
            </div>

            {editing.authMode === 'STATIC' && (
              <>
                <label className={labelCls}>Access Key ID</label>
                <input
                  value={editing.accessKeyId || ''}
                  onChange={e => setEditing({ ...editing, accessKeyId: e.target.value })}
                  className={`${inputCls} mb-3`}
                  autoComplete="off"
                />
                <label className={labelCls}>
                  {t('cloud.secretLabel', {
                    defaultValue: 'Secret Access Key (stored encrypted{{keep}})',
                    keep: editing.id && editing.hasSecret ? '; empty = keep current secret' : ''
                  })}
                </label>
                <input
                  type="password"
                  value={editing.secretKey || ''}
                  onChange={e => setEditing({ ...editing, secretKey: e.target.value })}
                  className={`${inputCls} mb-4`}
                  autoComplete="new-password"
                />
              </>
            )}

            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="btn-secondary">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button onClick={save} disabled={!editing.name?.trim()} className="btn-primary text-sm disabled:opacity-50">
                {t('common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}

      {/* Delete dialog */}
      {confirmDelete && (
        <DialogShell onClose={() => setConfirmDelete(null)} width="28rem" labelledBy="cloudaccountmanagement-dialog-title-2" role="alertdialog">
          <div className="p-6">
            <h2 id="cloudaccountmanagement-dialog-title-2" className="text-base font-semibold text-gray-900 mb-2">
              {t('cloud.deleteTitle', { defaultValue: 'Delete account' })}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
              {t('cloud.deleteText', {
                defaultValue: 'Delete "{{name}}"? Data sources referencing it fall back to their own credentials or the default chain.',
                name: confirmDelete.name
              })}
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button onClick={() => remove(confirmDelete)} className="btn-danger">
                {t('common.delete', { defaultValue: 'Delete' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default CloudAccountManagement;
