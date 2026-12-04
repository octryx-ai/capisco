import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Shield, Search, RefreshCw, UserCheck, Eye } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { PageHeader, Segmented } from '../../ui';
import { CxDialog } from '../../ui/CxDialog';
import { SettingsSection, SettingsRow, CxTabs, Notice, CxEmpty } from '../../ui/SettingsSection';
import DatasetACLManager from '../../DataManagement/DataSet/DatasetACLManager';
import './ACLManagement.css';

const ACLManagement = () => {
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();

  const [activeTab, setActiveTab] = useState('rules'); // 'rules' | 'simulator'
  const [userContexts, setUserContexts] = useState([]);
  const [datasets, setDatasets] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Rules tab filters & editor modal
  const [datasetQuery, setDatasetQuery] = useState('');
  const [ruleFilter, setRuleFilter] = useState('all'); // 'all' | 'restricted' | 'open'
  const [editingDataset, setEditingDataset] = useState(null);

  // Simulator tab state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [testResults, setTestResults] = useState(null);

  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('acl-management');
    }
  }, [setActiveMenu]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [contextsResponse, datasetsResponse] = await Promise.all([
        fetch(`${getBackendUrl()}/api/datasets/acl-test/user-context`, {
          headers: getApiHeaders()
        }),
        fetch(`${getBackendUrl()}/api/datasets`, {
          headers: getApiHeaders()
        })
      ]);

      if (contextsResponse.ok) {
        const contextData = await contextsResponse.json();
        setUserContexts(Array.isArray(contextData) ? contextData : [contextData]);
      } else {
        setUserContexts([]);
        setError(translate('datasetAccess.error.loading', 'Error loading ACL data.'));
        toast.error(translate('datasetAccess.error.loading', 'Error loading ACL data.'));
      }

      if (datasetsResponse.ok) {
        const datasetData = await datasetsResponse.json();
        setDatasets(Array.isArray(datasetData) ? datasetData : []);
      }
    } catch (err) {
      console.error('Error loading ACL data:', err);
      setError(translate('datasetAccess.error.loading', 'Error loading ACL data.'));
      toast.error(translate('datasetAccess.error.loading', 'Error loading ACL data.'));
    } finally {
      setIsLoading(false);
    }
  }, [getBackendUrl, getApiHeaders, translate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredDatasets = useMemo(() => {
    const q = datasetQuery.trim().toLowerCase();
    return datasets.filter(ds => {
      const ruleCount = ds.acl?.length || 0;
      if (ruleFilter === 'restricted' && ruleCount === 0) return false;
      if (ruleFilter === 'open' && ruleCount > 0) return false;
      if (!q) return true;
      return (
        (ds.name || '').toLowerCase().includes(q) || (ds.description || '').toLowerCase().includes(q) || (ds.dataSourceName || '').toLowerCase().includes(q)
      );
    });
  }, [datasets, datasetQuery, ruleFilter]);

  const restrictedCount = useMemo(() => datasets.filter(ds => (ds.acl?.length || 0) > 0).length, [datasets]);

  const testRLS = async datasetId => {
    if (!selectedUser) {
      toast.warning(translate('datasetAccess.select_user_first', 'Please select a user first.'));
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(`${getBackendUrl()}/api/datasets/acl-test/test-rls`, {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          userId: selectedUser.id,
          datasetId,
          query: `SELECT * FROM dataset_${datasetId} LIMIT 5`
        })
      });
      if (response.ok) {
        const result = await response.json();
        setTestResults({ userId: selectedUser.id, datasetId, ...result });
        toast.success(translate('datasetAccess.test_successful', 'RLS test completed.'));
      } else {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (err) {
      console.error('Error testing RLS:', err);
      toast.error(translate('datasetAccess.test_error', 'Error testing RLS.'));
    } finally {
      setIsLoading(false);
    }
  };

  const filteredContexts = userContexts.filter(
    ctx => ctx.username?.toLowerCase().includes(searchTerm.toLowerCase()) || ctx.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleACLUpdated = (datasetId, updatedACLs) => {
    setDatasets(prev => prev.map(ds => (ds.id === datasetId ? { ...ds, acl: updatedACLs } : ds)));
    setEditingDataset(prev => (prev && prev.id === datasetId ? { ...prev, acl: updatedACLs } : prev));
  };

  const ruleLabel = r => `${r.group?.name || r.groupName || `Group #${r.groupId}`} · ${r.accessType || 'READ'}`;
  const unrestrictedCount = datasets.length - restrictedCount;

  return (
    <div className="dataset-access-page">
      <PageHeader
        title={translate('datasetAccess.title', 'Access Control Lists (ACL)')}
        description={translate('datasetAccess.description', 'Manage user access permissions and row-level security for datasets')}
        count={isLoading && datasets.length === 0 ? undefined : datasets.length}
        search={
          activeTab === 'rules'
            ? {
                value: datasetQuery,
                onChange: setDatasetQuery,
                placeholder: translate('datasetAccess.searchDatasets', 'Search datasets')
              }
            : undefined
        }
        filters={
          activeTab === 'rules' ? (
            <Segmented
              ariaLabel={translate('datasetAccess.filter', 'Filter by rules')}
              value={ruleFilter}
              onChange={setRuleFilter}
              options={[
                { value: 'all', label: `${translate('datasetAccess.all', 'All')} ${datasets.length}` },
                { value: 'restricted', label: `${translate('datasetAccess.restricted', 'Restricted')} ${restrictedCount}` },
                { value: 'open', label: `${translate('datasetAccess.unrestricted', 'Unrestricted')} ${unrestrictedCount}` }
              ]}
            />
          ) : undefined
        }
      >
        <button type="button" onClick={loadData} disabled={isLoading} className="cx-btn">
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} aria-hidden="true" />
          {translate('refresh', 'Refresh')}
        </button>
      </PageHeader>

      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}

      <CxTabs
        idBase="acl"
        label={translate('datasetAccess.title', 'Access Control Lists (ACL)')}
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'rules', label: translate('datasetAccess.tabRules', 'Access rules'), count: `${restrictedCount}/${datasets.length}` },
          { id: 'simulator', label: translate('datasetAccess.tabSimulator', 'Access simulator') }
        ]}
      />

      <div role="tabpanel" id="acl-panel" aria-labelledby={`acl-tab-${activeTab}`}>
        {/* TAB 1: the datasets and the group rules on each */}
        {activeTab === 'rules' && (
          <div className="cx-table-card">
            <table className="cx-table">
              <colgroup>
                <col style={{ width: '30%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '21%' }} />
                <col style={{ width: '30%' }} />
                <col style={{ width: '10%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>{translate('datasetAccess.dataset', 'Dataset')}</th>
                  <th>{translate('datasetAccess.type', 'Type')}</th>
                  <th>{translate('datasetAccess.source', 'Source')}</th>
                  <th>{translate('datasetAccess.groupRules', 'Group rules')}</th>
                  <th>
                    <span className="sr-only">{translate('datasetAccess.actions', 'Actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {isLoading && datasets.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <CxEmpty title={translate('loading', 'Loading...')} />
                    </td>
                  </tr>
                ) : filteredDatasets.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <CxEmpty title={translate('datasetAccess.no_datasets', 'No datasets available')}>
                        {datasets.length > 0 ? translate('datasetAccess.noMatch', 'No dataset matches the search or filter.') : null}
                      </CxEmpty>
                    </td>
                  </tr>
                ) : (
                  filteredDatasets.map(ds => {
                    const rules = ds.acl || [];
                    return (
                      <tr key={ds.id}>
                        <td>
                          <span className="cx-table__name" title={ds.name}>
                            {ds.name}
                          </span>
                          {ds.description && (
                            <div className="cx-table__desc" title={ds.description}>
                              {ds.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="cx-badge">
                            {ds.type === 'STATIC' ? translate('datasetAccess.static', 'Static') : translate('datasetAccess.virtual', 'Virtual')}
                          </span>
                        </td>
                        <td>
                          <div className="dataset-access-muted" title={ds.dataSourceName || ''}>
                            {ds.dataSourceName || '—'}
                          </div>
                        </td>
                        <td>
                          {rules.length === 0 ? (
                            <span className="cx-badge">{translate('datasetAccess.unrestricted', 'Unrestricted')}</span>
                          ) : (
                            <div className="dataset-access-rules" title={rules.map(ruleLabel).join(', ')}>
                              {rules.slice(0, 3).map((r, idx) => (
                                <span key={r.id || idx} className="cx-badge cx-badge--info cx-badge--fit">
                                  <span className="cx-badge__text">{ruleLabel(r)}</span>
                                </span>
                              ))}
                              {rules.length > 3 && <span className="dataset-access-more">+{rules.length - 3}</span>}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button type="button" className="cx-btn" onClick={() => setEditingDataset(ds)}>
                            <Shield size={13} aria-hidden="true" />
                            {translate('datasetAccess.manage', 'Manage')}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: what a chosen user would see of each dataset */}
        {activeTab === 'simulator' && (
          <div className="dataset-access-page">
            <div className="dataset-access-split">
              <SettingsSection
                title={translate('datasetAccess.user_contexts', 'User Contexts')}
                help={translate('datasetAccess.pickUser', 'Pick the user whose access you want to check.')}
                body="flush"
                actions={
                  <div className="cx-search">
                    <Search size={13} aria-hidden="true" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      placeholder={translate('datasetAccess.search_users', 'Search users...')}
                      aria-label={translate('datasetAccess.search_users', 'Search users...')}
                      style={{ width: '180px' }}
                    />
                  </div>
                }
              >
                <div className="dataset-access-scroll">
                  {filteredContexts.length === 0 ? (
                    <CxEmpty title={isLoading ? translate('loading', 'Loading...') : translate('datasetAccess.no_users_found', 'No users found')} />
                  ) : (
                    <ul className="dataset-access-list">
                      {filteredContexts.map(ctx => {
                        const selected = selectedUser?.id === ctx.id;
                        return (
                          <li key={ctx.id}>
                            <button type="button" className="dataset-access-item" aria-pressed={selected} onClick={() => setSelectedUser(ctx)}>
                              <div className="dataset-access-item__main">
                                <div className="dataset-access-item__name">{ctx.username}</div>
                                {ctx.email && <div className="dataset-access-item__meta">{ctx.email}</div>}
                                {ctx.rlsClauses &&
                                  ctx.rlsClauses.slice(0, 2).map((clause, index) => (
                                    <code key={index} className="dataset-access-clause" title={clause}>
                                      {clause}
                                    </code>
                                  ))}
                              </div>
                              <span className="dataset-access-item__side">
                                {ctx.isAdmin && <span className="cx-badge cx-badge--danger cx-badge--sm">ADMIN</span>}
                                <span>
                                  {ctx.groupCount || 0} {translate('datasetAccess.groups', 'groups')}
                                </span>
                                {selected && <UserCheck size={14} className="dataset-access-item__check" aria-hidden="true" />}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </SettingsSection>

              <SettingsSection
                title={translate('datasetAccess.dataset_access', 'Dataset Access Test')}
                help={
                  selectedUser
                    ? `${translate('datasetAccess.testing_for', 'Testing access for')}: ${selectedUser.username}`
                    : translate('datasetAccess.select_user_to_test', 'Select a user to test dataset access')
                }
                body="flush"
              >
                <div className="dataset-access-scroll">
                  {datasets.length === 0 ? (
                    <CxEmpty title={translate('datasetAccess.no_datasets', 'No datasets available')} />
                  ) : (
                    <ul className="dataset-access-list">
                      {datasets.map(dataset => (
                        <li key={dataset.id}>
                          <div className="dataset-access-item">
                            <div className="dataset-access-item__main">
                              <div className="dataset-access-item__name" title={dataset.name}>
                                {dataset.name}
                              </div>
                              {(dataset.description || dataset.tableName) && (
                                <div className="dataset-access-item__meta" title={dataset.description || ''}>
                                  {dataset.tableName ? `${translate('datasetAccess.table', 'Table')}: ${dataset.tableName}` : dataset.description}
                                </div>
                              )}
                            </div>
                            <button type="button" className="cx-btn" onClick={() => testRLS(dataset.id)} disabled={!selectedUser || isLoading}>
                              <Eye size={13} aria-hidden="true" />
                              {translate('datasetAccess.test', 'Test')}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </SettingsSection>
            </div>

            {testResults && (
              <SettingsSection title={translate('datasetAccess.test_results', 'Test Results')}>
                <SettingsRow label={translate('datasetAccess.access_status', 'Access Status')}>
                  <span className={`cx-badge ${testResults.hasAccess ? 'cx-badge--ok' : 'cx-badge--danger'}`}>
                    {testResults.hasAccess
                      ? translate('datasetAccess.access_granted', 'Access Granted')
                      : translate('datasetAccess.access_denied', 'Access Denied')}
                  </span>
                </SettingsRow>
                <SettingsRow label={translate('datasetAccess.admin_bypass', 'Admin Bypass')}>
                  <span className={`cx-badge ${testResults.adminBypass ? 'cx-badge--warn' : ''}`}>
                    {testResults.adminBypass ? translate('datasetAccess.yes', 'Yes') : translate('datasetAccess.no', 'No')}
                  </span>
                </SettingsRow>
                {testResults.modifiedQuery && (
                  <SettingsRow label={translate('datasetAccess.modified_query', 'Modified Query')} top>
                    <pre className="dataset-access-code">{testResults.modifiedQuery}</pre>
                  </SettingsRow>
                )}
              </SettingsSection>
            )}
          </div>
        )}
      </div>

      {/* Manage Dataset ACL dialog */}
      {editingDataset && (
        <CxDialog
          onClose={() => setEditingDataset(null)}
          title={editingDataset.name}
          subtitle={editingDataset.description || undefined}
          icon={<Shield size={15} />}
          size="md"
          footer={
            <button type="button" className="cx-btn" onClick={() => setEditingDataset(null)}>
              {translate('datasetAccess.close', 'Close')}
            </button>
          }
        >
          <DatasetACLManager
            datasetId={editingDataset.id}
            initialACLs={editingDataset.acl || []}
            onACLChange={updated => handleACLUpdated(editingDataset.id, updated)}
          />
        </CxDialog>
      )}
    </div>
  );
};

export default ACLManagement;
