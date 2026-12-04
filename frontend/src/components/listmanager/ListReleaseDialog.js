import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Search, X, X as XIcon, Check, Building } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import { useConfirm } from '../../context/ConfirmContext';
import { DialogShell } from '../ui';

/** Show release status and entry counts for every tenant. Revoking a release preserves the tenant's entries. */
/**
 * How a tenant holds the list, said in the reader's language.
 *
 * <p>Built from the facts the server sends rather than from a sentence it
 * composed: a sentence written in the backend would arrive in English on a
 * French page.
 */
const stateOf = (row, t) => {
  if (row.owner) {
    return t('lists.releaseOwner', { defaultValue: 'Owns the list' });
  }
  if (row.tenantWide) {
    return t('lists.releaseTenantWide', { defaultValue: 'The whole tenant' });
  }
  const groups = (row.groups || []).length;
  return t('lists.releaseGroups', {
    count: groups,
    defaultValue: '{{count}} group of this tenant',
    defaultValue_other: '{{count}} groups of this tenant'
  });
};

const ListReleaseDialog = ({ isOpen, onClose, listDefinition }) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyTenant, setBusyTenant] = useState(null);
  const [search, setSearch] = useState('');
  const [onlyReleased, setOnlyReleased] = useState(false);

  useEffect(() => {
    if (isOpen && listDefinition) {
      load();
    }
  }, [isOpen, listDefinition]);

  const load = async () => {
    try {
      setLoading(true);
      setData(await listManagementService.getReleases(listDefinition.id));
    } catch (error) {
      toast.error(t('lists.releasesLoadFailed', { defaultValue: 'The releases could not be loaded' }));
      console.error('Error loading releases:', error);
    } finally {
      setLoading(false);
    }
  };

  const grant = async (tenant, groupId) => {
    try {
      setBusyTenant(tenant.tenantId);
      const result = await listManagementService.grantRelease(listDefinition.id, tenant.tenantId, groupId);
      toast.success(
        result.alreadyHeld
          ? t('lists.grantedAlready', {
              list: result.listName,
              tenant: result.tenantName,
              defaultValue: '{{tenant}} already had "{{list}}".'
            })
          : t('lists.granted', {
              list: result.listName,
              tenant: result.tenantName,
              defaultValue: '"{{list}}" is now released to {{tenant}}.'
            })
      );
      await load();
    } catch (error) {
      toast.error(error?.response?.data?.message || t('lists.releaseFailed', { defaultValue: 'The release could not be changed' }));
    } finally {
      setBusyTenant(null);
    }
  };

  const revoke = async tenant => {
    /*
     * Asked about, always. The entries are kept, but the customer stops seeing
     * a list they may have been maintaining for years, and that is not a click
     * to make on the way past.
     */
    const ok = await confirm({
      title: t('lists.revokeTitle', { defaultValue: 'Take the list away?' }),
      message:
        tenant.entries > 0
          ? t('lists.revokeTextWithEntries', {
              tenant: tenant.tenantName,
              entries: tenant.entries,
              defaultValue: '{{tenant}} will no longer see this list. Their {{entries}} entries are kept and reappear if it is released to them again.'
            })
          : t('lists.revokeText', {
              tenant: tenant.tenantName,
              defaultValue: '{{tenant}} will no longer see this list.'
            }),
      confirmText: t('lists.revokeConfirm', { defaultValue: 'Take it away' })
    });
    if (!ok) return;

    try {
      setBusyTenant(tenant.tenantId);
      const result = await listManagementService.revokeRelease(listDefinition.id, tenant.tenantId);
      toast.success(
        result.entriesKept > 0
          ? t('lists.revokedWithEntries', {
              list: result.listName,
              tenant: result.tenantName,
              entries: result.entriesKept,
              defaultValue: '{{tenant}} no longer has "{{list}}". Their {{entries}} entries are kept.'
            })
          : t('lists.revoked', {
              list: result.listName,
              tenant: result.tenantName,
              defaultValue: '{{tenant}} no longer has "{{list}}".'
            })
      );
      await load();
    } catch (error) {
      toast.error(error?.response?.data?.message || t('lists.releaseFailed', { defaultValue: 'The release could not be changed' }));
    } finally {
      setBusyTenant(null);
    }
  };

  /**
   * One group's release back, without touching whether the tenant has the list.
   *
   * <p>Asked about like any revoke: the people in that group stop seeing a list
   * they may have been maintaining, even though their tenant keeps it.
   */
  const revokeGroup = async (tenant, group) => {
    const ok = await confirm({
      title: t('lists.revokeGroupTitle', { defaultValue: "Take the group's release back?" }),
      message: t('lists.revokeGroupText', {
        group: group.name,
        tenant: tenant.tenantName,
        defaultValue: '{{group}} will no longer be able to use this list. {{tenant}} keeps it.'
      }),
      confirmText: t('lists.revokeConfirm', { defaultValue: 'Take it away' })
    });
    if (!ok) return;

    try {
      setBusyTenant(tenant.tenantId);
      await listManagementService.revokeRelease(listDefinition.id, tenant.tenantId, group.id);
      await load();
    } catch (error) {
      toast.error(error?.response?.data?.message || t('lists.releaseFailed', { defaultValue: 'The release could not be changed' }));
    } finally {
      setBusyTenant(null);
    }
  };

  const rows = useMemo(() => {
    const all = data?.tenants || [];
    const needle = search.trim().toLowerCase();
    return all.filter(row => (!onlyReleased || row.released) && (!needle || (row.tenantName || '').toLowerCase().includes(needle)));
  }, [data, search, onlyReleased]);

  if (!isOpen || !listDefinition) return null;

  return (
    <DialogShell onClose={onClose} width="48rem" labelledBy="listreleasedialog-dialog-title">
      <div className="flex justify-between items-start p-6 pb-4">
        <div>
          <h2 id="listreleasedialog-dialog-title" className="text-base font-semibold text-gray-900">
            {t('lists.releases', { defaultValue: 'Releases' })} - {listDefinition.name}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {t('lists.releasesHint', {
              defaultValue: 'Only the tenants released here see this list. A tenant keeps their own entries either way.'
            })}
          </p>
        </div>
        <button onClick={onClose} className="btn-icon">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-6 pb-4 flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('lists.searchTenants', { defaultValue: 'Search tenants' })}
            className="input w-full pl-9 pr-3"
          />
        </div>
        <label className="flex items-center whitespace-nowrap text-sm text-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={onlyReleased} onChange={e => setOnlyReleased(e.target.checked)} className="h-4 w-4 mr-2 border-gray-300 rounded" />
          {t('lists.onlyReleased', { defaultValue: 'Only those who have it' })}
        </label>
        <span className="text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
          {t('lists.releasedCount', {
            released: data?.releasedTo ?? 0,
            total: data?.tenants?.length ?? 0,
            defaultValue: '{{released}} of {{total}}'
          })}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-6">
        {loading && <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">{t('common.loading', { defaultValue: 'Loading...' })}</p>}
        {!loading && rows.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">{t('lists.noTenants', { defaultValue: 'No tenant matches.' })}</p>
        )}
        {!loading && rows.length > 0 && (
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {t('lists.col.tenant', { defaultValue: 'Tenant' })}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-left text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {t('lists.releaseState', { defaultValue: 'Release' })}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-right text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {t('lists.col.entries', { defaultValue: 'Entries' })}
                </th>
                <th
                  scope="col"
                  className="px-4 py-2 text-right text-xs font-medium"
                  style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                >
                  {t('common.actions', { defaultValue: 'Actions' })}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {rows.map(row => (
                <tr key={row.tenantId} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <td className="px-4 py-2 text-sm text-gray-900 dark:text-gray-100">
                    {/*
                     * Indented by its place in the tree. Half the tenants here
                     * are somebody's sub-tenant, and a flat list of a hundred
                     * names makes a release impossible to judge: releasing to
                     * a processor and releasing to one of its members look the
                     * same until you can see which is which.
                     */}
                    <div className="flex items-center" style={{ paddingLeft: `${(row.depth || 0) * 18}px` }}>
                      <Building className="h-4 w-4 text-gray-500 dark:text-gray-400 mr-2 shrink-0" />
                      <span>
                        {row.tenantName}
                        {row.parentTenantName && (
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            {t('lists.underTenant', {
                              parent: row.parentTenantName,
                              defaultValue: 'under {{parent}}'
                            })}
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {row.released ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full font-medium bg-green-100 text-green-800">
                        <Check className="h-3 w-3 mr-1" />
                        {stateOf(row, t)}
                      </span>
                    ) : (
                      <span className="text-gray-500 dark:text-gray-400">{t('lists.notReleased', { defaultValue: 'Not released' })}</span>
                    )}
                    {row.groups && row.groups.length > 0 && (
                      /*
                       * Which groups hold it. Shown as chips rather than a
                       * count, because "released to 2 groups" does not answer
                       * the question somebody opened this to ask.
                       */
                      <span className="block mt-1">
                        {row.groups.map(g => (
                          <button
                            key={g.id}
                            onClick={() => revokeGroup(row, g)}
                            disabled={busyTenant === row.tenantId}
                            title={t('lists.revokeGroup', { defaultValue: "Take this group's release back" })}
                            className="inline-flex items-center mr-1 mb-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 hover:bg-blue-200
                              disabled:opacity-50"
                          >
                            {g.name}
                            <XIcon className="h-3 w-3 ml-1" />
                          </button>
                        ))}
                      </span>
                    )}
                    {row.availableGroups && row.availableGroups.length > 0 && (
                      <select
                        value=""
                        onChange={e => e.target.value && grant(row, Number(e.target.value))}
                        disabled={busyTenant === row.tenantId}
                        className="input input-sm mt-1"
                      >
                        <option value="">{t('lists.addGroup', { defaultValue: '+ release to a group' })}</option>
                        {row.availableGroups
                          .filter(g => !(row.groups || []).some(h => h.id === g.id))
                          .map(g => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                      </select>
                    )}
                    {row.subTenants > 0 && (
                      /*
                       * A release does not travel down the tree, so a released
                       * processor says nothing about its members. This is the
                       * number that says it.
                       */
                      <span className={`block mt-1 ${row.subTenantsReleased === 0 ? 'text-gray-500 dark:text-gray-400' : 'text-gray-700 dark:text-gray-300'}`}>
                        {t('lists.subTenantsReleased', {
                          released: row.subTenantsReleased,
                          total: row.subTenants,
                          defaultValue: '{{released}} of {{total}} sub-tenants'
                        })}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right text-sm tabular-nums text-gray-700 dark:text-gray-300">{row.entries}</td>
                  <td className="px-4 py-2 text-right">
                    {row.owner ? (
                      /* Nothing to revoke: the owner has it without a release. */
                      <span className="text-xs text-gray-500 dark:text-gray-400">{t('lists.owner', { defaultValue: 'Owner' })}</span>
                    ) : row.released ? (
                      <button onClick={() => revoke(row)} disabled={busyTenant === row.tenantId} className="btn-secondary btn-sm">
                        {t('lists.revoke', { defaultValue: 'Take away' })}
                      </button>
                    ) : (
                      <button onClick={() => grant(row)} disabled={busyTenant === row.tenantId} className="btn-secondary btn-sm disabled:opacity-50">
                        {t('lists.grant', { defaultValue: 'Release' })}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </DialogShell>
  );
};

export default ListReleaseDialog;
