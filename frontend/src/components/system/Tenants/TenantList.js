import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, RefreshCw, AlertTriangle, ChevronsUpDown, ChevronsDownUp, Search } from 'lucide-react';
import TenantDialog from './TenantDialog';
import AliasDialog from './AliasDialog';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import TenantDataIdNotices from './TenantDataIdNotices';
import { tenantTreeRows } from './TenantTreeRows';
import { tenantDeleteErrorText } from './tenantDeleteError';
import { buildTenantTree, duplicateDataIds, groupAliasesByTenant, matchingTenantIds, tenantsWithoutDataId } from './tenantTree';
import '../../ui/capisco-tables.css';

/** The tenant hierarchy as an expandable tree with aliases, search and data-id health warnings. */
const TenantList = () => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [tenants, setTenants] = useState([]);
  const [aliases, setAliases] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const [isTenantDialogOpen, setIsTenantDialogOpen] = useState(false);
  // null while creating, the tenant id while editing.
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [tenantToDelete, setTenantToDelete] = useState(null);

  const [expanded, setExpanded] = useState(() => new Set());
  const [search, setSearch] = useState('');
  // { tenant, alias } of the alias being created or edited.
  const [aliasDialog, setAliasDialog] = useState(null);

  const API_URL = `${getBackendUrl()}/api/tenants`;

  const fetchTenants = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Both requests start together; without aliases the tenants are still listed.
      const aliasRequest = fetch(`${getBackendUrl()}/api/tenant-aliases`, { headers: getApiHeaders() })
        .then(r => (r.ok ? r.json() : []))
        .catch(() => []);
      const response = await fetch(API_URL, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const [data, aliasData] = await Promise.all([response.json(), aliasRequest]);
      // One render with tenants, aliases and the opened roots: never a half-loaded tree with only the root row.
      setTenants(data);
      setAliases(aliasData);
      setExpanded(previous => (previous.size ? previous : new Set(data.filter(t => t.parentId === null || t.parentId === undefined).map(t => t.id))));
    } catch (err) {
      console.error('Error fetching tenants:', err);
      setError(translate('componentTenant.tenant.errorLoading', 'Error loading tenants.'));
      toast.error(translate('componentTenant.tenant.errorLoading', 'Error loading tenants.'));
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getBackendUrl, getApiHeaders, translate]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  const handleAddTenant = () => {
    setSelectedTenantId(null);
    setIsTenantDialogOpen(true);
  };

  const handleEditTenant = tenant => {
    setSelectedTenantId(tenant.id);
    setIsTenantDialogOpen(true);
  };

  const handleDeleteTenant = tenant => {
    setTenantToDelete(tenant);
    setIsDeleteModalOpen(true);
  };

  const handleCloseTenantDialog = (shouldRefresh = false) => {
    setIsTenantDialogOpen(false);
    setSelectedTenantId(null);
    if (shouldRefresh) {
      fetchTenants();
    }
  };

  const confirmDeleteTenant = async () => {
    if (!tenantToDelete) return;
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/${tenantToDelete.id}`, {
        method: 'DELETE',
        headers: getApiHeaders(false)
      });
      if (!response.ok) {
        throw new Error(await tenantDeleteErrorText(response, translate));
      }
      toast.success(translate('componentTenant.tenant.deleteSuccess', 'Tenant deleted successfully!'));
      setIsDeleteModalOpen(false);
      setTenantToDelete(null);
      fetchTenants();
    } catch (err) {
      console.error('Error deleting tenant:', err);
      toast.error(translate('componentTenant.tenant.deleteError', 'Error deleting tenant: {message}').replace('{message}', err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const tree = useMemo(() => buildTenantTree(tenants), [tenants]);
  const aliasesOf = useMemo(() => groupAliasesByTenant(aliases), [aliases]);

  const deleteAlias = async alias => {
    try {
      const response = await fetch(`${getBackendUrl()}/api/tenant-aliases/${alias.id}`, { method: 'DELETE', headers: getApiHeaders(false) });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      toast.success(translate('componentTenant.tenant.alias.deleted', 'Alias removed.'));
      fetchTenants();
    } catch (err) {
      toast.error(translate('componentTenant.tenant.alias.deleteError', 'The alias could not be removed: {message}').replace('{message}', err.message));
    }
  };

  const matching = useMemo(() => matchingTenantIds(search, tenants, tree, aliasesOf), [search, tenants, tree, aliasesOf]);

  const toggle = id => {
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(tenants.map(t => t.id)));
  const collapseAll = () => setExpanded(new Set());

  const duplicateIds = useMemo(() => duplicateDataIds(tenants), [tenants]);
  const duplicateCount = duplicateIds.size;
  const blindIds = useMemo(() => tenantsWithoutDataId(tenants), [tenants]);
  const blindCount = blindIds.size;

  const rowContext = {
    translate,
    tree,
    matching,
    expanded,
    aliasesOf,
    duplicateIds,
    blindIds,
    onToggle: toggle,
    onAddAlias: tenant => setAliasDialog({ tenant, alias: null }),
    onEdit: handleEditTenant,
    onDelete: handleDeleteTenant,
    onEditAlias: (tenant, alias) => setAliasDialog({ tenant, alias }),
    onDeleteAlias: deleteAlias
  };
  const rows = tree.roots.filter(root => !matching || matching.has(root.id)).flatMap(root => tenantTreeRows(root, 0, new Set(), rowContext));

  return (
    <div>
      <div className="admin-directory-sectionbar">
        <div className="flex items-center gap-2">
          <h2 className="admin-directory-sectionbar__title">{translate('componentTenant.tenant.list.title', 'Tenants')}</h2>
          {!(isLoading && !tenants.length) && <span className="cx-badge">{tenants.length}</span>}
          <div className="cx-search">
            <Search size={13} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={translate('componentTenant.tenant.searchPlaceholder', 'Search name or identifier')}
              aria-label={translate('componentTenant.tenant.searchPlaceholder', 'Search name or identifier')}
            />
          </div>
        </div>
        <div className="admin-directory-sectionbar__controls">
          <button type="button" onClick={expandAll} disabled={isLoading} className="cx-btn">
            <ChevronsUpDown size={13} aria-hidden="true" />
            {translate('componentTenant.tenant.expandAll', 'Expand all')}
          </button>
          <button type="button" onClick={collapseAll} disabled={isLoading} className="cx-btn">
            <ChevronsDownUp size={13} aria-hidden="true" />
            {translate('componentTenant.tenant.collapseAll', 'Collapse all')}
          </button>
          <button
            type="button"
            onClick={fetchTenants}
            disabled={isLoading}
            className="cx-btn"
            title={translate('componentTenant.tenant.refreshTooltip', 'Refresh List')}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            {translate('translation.refreshbutton', 'Refresh')}
          </button>
          <button type="button" onClick={handleAddTenant} disabled={isLoading} className="cx-btn cx-btn--primary">
            <Plus size={13} />
            {translate('componentTenant.tenant.addButton', 'Add Tenant')}
          </button>
        </div>
      </div>

      {error && !isLoading && (
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <TenantDataIdNotices duplicateCount={duplicateCount} blindCount={blindCount} translate={translate} />

      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table admin-directory-table">
            <colgroup>
              <col />
              <col style={{ width: '14%' }} />
              <col style={{ width: '120px' }} />
              <col style={{ width: '112px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentTenant.tenant.table.name', 'Name')}</th>
                <th scope="col">{translate('componentTenant.tenant.form.externalKey', 'Data ID')}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {translate('componentTenant.tenant.table.properties', 'Properties Set')}
                </th>
                <th scope="col">
                  <span className="sr-only">{translate('componentTenant.tenant.table.actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !tenants.length ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="4">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__text">{translate('componentTenant.tenant.loadingTenants', 'Loading tenants...')}</p>
                    </div>
                  </td>
                </tr>
              ) : !isLoading && tenants.length === 0 && !error ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="4">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">{translate('componentTenant.tenant.noTenantsFound', 'No tenants found.')}</p>
                    </div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="4">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">{translate('componentTenant.tenant.noSearchMatch', 'No tenant matches the search.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows
              )}
            </tbody>
          </table>
        </div>
      </div>

      {aliasDialog && (
        <AliasDialog
          isOpen
          tenant={aliasDialog.tenant}
          alias={aliasDialog.alias}
          onClose={shouldRefresh => {
            setAliasDialog(null);
            if (shouldRefresh) fetchTenants();
          }}
        />
      )}

      {isTenantDialogOpen && <TenantDialog isOpen={isTenantDialogOpen} onClose={handleCloseTenantDialog} tenantId={selectedTenantId} />}

      {isDeleteModalOpen && tenantToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteTenant}
          title={translate('componentTenant.tenant.delete.title', 'Delete Tenant')}
          message={translate(
            'componentTenant.tenant.delete.message',
            'Are you sure you want to delete the tenant "{tenantName}"? This may affect sub-tenants.'
          ).replace('{tenantName}', tenantToDelete.name)}
          isLoading={isLoading}
        />
      )}
    </div>
  );
};

export default TenantList;
