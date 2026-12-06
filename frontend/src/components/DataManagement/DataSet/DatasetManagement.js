import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, Edit, Trash2, RefreshCw, Table, Database, BarChart2, AlertCircle, Code, Play } from 'lucide-react';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

// Import components
import DatasetForm from './DatasetForm';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import QueryDialog from './QueryDialog';
import { SemanticsDialog } from '../../../appbuilder/components/chartbuilder/semantics/SemanticsDialog';
import { PageHeader, Segmented } from '../../ui';
import '../../ui/capisco-data.css';
import useBuilderWorkspace from '../../WorkspaceOwnership/useBuilderWorkspace';
import BuilderWorkspaceLabel from '../../WorkspaceOwnership/BuilderWorkspaceLabel';
import OwnedGroups from '../../WorkspaceOwnership/OwnedGroups';
import OwnerBadge from '../../WorkspaceOwnership/OwnerBadge';
import useRequestedEditorTarget from '../../WorkspaceSettings/useRequestedEditorTarget';

const DatasetManagement = () => {
  const outletContext = useOutletContext() || {};
  const { setActiveMenu } = outletContext;
  const { getBackendUrl, getApiHeaders, hasRole } = useAuth();
  // chart semantics (metrics, field setup) are maintained by administrators only - the server enforces the same
  const isAdmin = typeof hasRole === 'function' && hasRole('ADMIN');
  const [semanticsFor, setSemanticsFor] = useState(null);
  const { translate } = useDynamicTranslation();
  const [datasets, setDatasets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [selectedDatasetId, setSelectedDatasetId] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [datasetToDelete, setDatasetToDelete] = useState(null);
  const [showQueryDialog, setShowQueryDialog] = useState(false);
  const [selectedDatasetForQuery, setSelectedDatasetForQuery] = useState(null);
  const builder = useBuilderWorkspace();

  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('datasets');
    }
    if (!builder.loading) fetchDatasets();
  }, [setActiveMenu, builder.loading, builder.workspaceId]);

  const fetchDatasets = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const query = builder.workspaceId ? `?workspaceId=${builder.workspaceId}` : '';
      const response = await axios.get(`${getBackendUrl()}/api/datasets${query}`, { headers: getApiHeaders() });
      setDatasets(response.data);
    } catch (err) {
      console.error('Error fetching datasets:', err);
      setError(translate('componentProps.dataset.error.load', 'Failed to load datasets.'));
      toast.error(translate('componentProps.dataset.error.load', 'Failed to load datasets.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddDataset = () => {
    setSelectedDatasetId(null);
    setShowForm(true);
  };

  const handleEditDataset = id => {
    setSelectedDatasetId(id);
    setShowForm(true);
  };

  useRequestedEditorTarget(!isLoading && !builder.loading, target =>
    target === 'new' ? handleAddDataset() : handleEditDataset(target)
  );

  const handleCloseForm = (shouldRefresh = false) => {
    setShowForm(false);
    setSelectedDatasetId(null);
    if (shouldRefresh) {
      fetchDatasets();
    }
  };

  const handleDeleteClick = dataset => {
    setDatasetToDelete(dataset);
    setIsDeleteModalOpen(true);
  };

  const handleQueryClick = dataset => {
    setSelectedDatasetForQuery(dataset);
    setShowQueryDialog(true);
  };

  const handleCloseQueryDialog = () => {
    setShowQueryDialog(false);
    setSelectedDatasetForQuery(null);
  };

  const confirmDeleteDataset = async () => {
    if (!datasetToDelete) return;

    setIsLoading(true);
    try {
      await axios.delete(`${getBackendUrl()}/api/datasets/${datasetToDelete.id}`, { headers: getApiHeaders() });

      toast.success(translate('componentProps.dataset.delete.success', 'Dataset deleted successfully.'));
      setIsDeleteModalOpen(false);
      setDatasetToDelete(null);
      fetchDatasets();
    } catch (err) {
      console.error('Error deleting dataset:', err);
      toast.error(
        translate('componentProps.dataset.delete.error', 'Error deleting dataset: {message}').replace('{message}', err.response?.data || err.message)
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Filter datasets based on search term and the type segment
  const term = searchTerm.trim().toLowerCase();
  const filteredDatasets = datasets.filter(
    dataset =>
      (typeFilter === 'ALL' || (typeFilter === 'STATIC') === (dataset.type === 'STATIC')) &&
      (term === '' ||
        dataset.name.toLowerCase().includes(term) ||
        (dataset.description && dataset.description.toLowerCase().includes(term)) ||
        dataset.dataSourceName?.toLowerCase().includes(term))
  );

  return (
    <div className="data-management-stack">
      <PageHeader
        title={translate('componentProps.dataset.title', 'Datasets')}
        description={translate('datasets.description', 'Named tables and queries on a data source; pages, charts and workflows read data through them.')}
        count={isLoading && !datasets.length ? undefined : datasets.length}
        search={{
          value: searchTerm,
          onChange: setSearchTerm,
          placeholder: translate('componentProps.dataset.search.placeholder', 'Search datasets...')
        }}
        filters={
          <Segmented
            ariaLabel={translate('componentProps.dataset.table.header.type', 'Type')}
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'ALL', label: translate('datasets.all', 'All') },
              { value: 'VIRTUAL', label: translate('componentProps.dataset.type.virtual', 'Virtual') },
              { value: 'STATIC', label: translate('componentProps.dataset.type.static', 'Static') }
            ]}
          />
        }
      >
        <BuilderWorkspaceLabel picked={builder.picked} workspace={builder.pickedWorkspace} />
        <button
          type="button"
          onClick={fetchDatasets}
          disabled={isLoading}
          className="cx-btn cx-btn--icon"
          title={translate('refreshbutton', 'Refresh')}
          aria-label={translate('refreshbutton', 'Refresh')}
        >
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
        </button>
        <button type="button" onClick={handleAddDataset} disabled={isLoading} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {translate('componentProps.dataset.button.add', 'Add Dataset')}
        </button>
      </PageHeader>

      {error && (
        <div className="data-management-notice data-management-notice--error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset List */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table">
            <colgroup>
              <col style={{ width: '30%' }} />
              <col style={{ width: '84px' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '96px' }} />
              <col style={{ width: '84px' }} />
              <col style={{ width: '128px' }} />
              <col style={{ width: '136px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentProps.dataset.table.header.name', 'Name')}</th>
                <th scope="col">{translate('componentProps.dataset.table.header.type', 'Type')}</th>
                <th scope="col">{translate('componentProps.dataset.table.header.source', 'Source')}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {translate('componentProps.dataset.table.header.columns', 'Columns')}
                </th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {translate('componentProps.dataset.table.header.metrics', 'Metrics')}
                </th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {translate('componentProps.dataset.table.header.acl', 'Access')}
                </th>
                <th scope="col">
                  <span className="sr-only">{translate('componentProps.dataset.table.header.actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !datasets.length ? (
                <tr className="data-management-empty-row">
                  <td colSpan="7" className="data-management-empty">
                    <div className="data-management-empty__text">{translate('componentProps.dataset.table.loading', 'Loading datasets...')}</div>
                  </td>
                </tr>
              ) : filteredDatasets.length === 0 ? (
                <tr className="data-management-empty-row">
                  <td colSpan="7" className="data-management-empty">
                    <div className="data-management-empty__title">{translate('componentProps.dataset.table.empty', 'No datasets found.')}</div>
                    <div className="data-management-empty__text">
                      {term || typeFilter !== 'ALL'
                        ? translate('datasets.noMatch', 'Nothing matches the search or filter.')
                        : translate('datasets.emptyHint', 'Add a dataset on one of the data sources to use its data in pages and workflows.')}
                    </div>
                  </td>
                </tr>
              ) : (
                <OwnedGroups items={filteredDatasets} picked={builder.picked} colSpan={7} render={ds => {
                  const columns = ds.columns?.length || 0;
                  const activeColumns = ds.columns?.filter(c => c.active).length || 0;
                  const metrics = ds.metrics?.length || 0;
                  const rules = ds.acl?.length || 0;
                  return (
                    <tr key={ds.id}>
                      <td>
                        <div className="data-management-namecell">
                          {ds.type === 'STATIC' ? <Table size={14} aria-hidden="true" /> : <Code size={14} aria-hidden="true" />}
                          <span className="cx-table__name" title={ds.name}>
                            {ds.name}
                          </span>
                        </div>
                        {ds.description && (
                          <div className="cx-table__desc" style={{ paddingLeft: '22px' }} title={ds.description}>
                            {ds.description}
                          </div>
                        )}
                        <div style={{ paddingLeft: '16px' }}>
                          <OwnerBadge item={ds} kind="dataset" workspaces={builder.workspaces} admin={builder.admin}
                            onChanged={fetchDatasets} />
                        </div>
                      </td>
                      <td>
                        <span className={ds.type === 'STATIC' ? 'cx-badge' : 'cx-badge data-management-badge--info'}>
                          {ds.type === 'STATIC'
                            ? translate('componentProps.dataset.type.static', 'Static')
                            : translate('componentProps.dataset.type.virtual', 'Virtual')}
                        </span>
                      </td>
                      <td>
                        <div className="data-management-namecell">
                          <Database size={12} aria-hidden="true" />
                          {ds.dataSourceIds && ds.dataSourceIds.length > 1 ? (
                            <span className="data-management-truncate">
                              {ds.dataSourceIds.length} {translate('componentProps.dataset.datasources_count', 'Datasources')}
                            </span>
                          ) : (
                            <span className="data-management-truncate" title={ds.dataSourceName || ''}>
                              {ds.dataSourceName || translate('componentProps.dataset.source.na', 'N/A')}
                            </span>
                          )}
                        </div>
                        <div className="cx-table__desc" style={{ paddingLeft: '20px' }} title={ds.type === 'STATIC' ? ds.tableName : undefined}>
                          {ds.type === 'STATIC' ? (
                            <span className="data-management-mono">{ds.tableName}</span>
                          ) : (
                            translate('componentProps.dataset.source.query', 'Query')
                          )}
                        </div>
                      </td>
                      <td
                        className="data-management-num"
                        title={translate('componentProps.dataset.columns.count', '{count} columns').replace('{count}', columns)}
                      >
                        {columns}
                        <span className="data-management-muted"> ({activeColumns})</span>
                      </td>
                      <td
                        className="data-management-num"
                        title={translate('componentProps.dataset.metrics.count', '{count} metrics').replace('{count}', metrics)}
                      >
                        <span className={metrics ? undefined : 'data-management-muted'}>{metrics}</span>
                      </td>
                      <td className="data-management-num" title={translate('componentProps.dataset.acl.count', '{count} rules').replace('{count}', rules)}>
                        <span className={rules ? undefined : 'data-management-muted'}>{rules}</span>
                      </td>
                      <td>
                        <div className="cx-table__actions" style={{ width: '100%' }}>
                          <button
                            type="button"
                            onClick={() => handleQueryClick(ds)}
                            title={translate('componentProps.dataset.action.query', 'Query')}
                            aria-label={translate('componentProps.dataset.action.query', 'Query')}
                            className="cx-btn cx-btn--icon"
                          >
                            <Play size={14} />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setSemanticsFor(ds.id)}
                              title={translate('chartBuilder.semantics.open.fromDataset', 'Chart semantics: metrics and fields')}
                              aria-label={translate('chartBuilder.semantics.open.fromDataset', 'Chart semantics: metrics and fields')}
                              className="cx-btn cx-btn--icon"
                            >
                              <BarChart2 size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditDataset(ds.id)}
                            title={translate('componentProps.dataset.action.edit', 'Edit')}
                            aria-label={translate('componentProps.dataset.action.edit', 'Edit')}
                            className="cx-btn cx-btn--icon"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(ds)}
                            title={translate('componentProps.dataset.action.delete', 'Delete')}
                            aria-label={translate('componentProps.dataset.action.delete', 'Delete')}
                            className="cx-btn cx-btn--icon cx-btn--danger"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }} />
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dataset Form Modal */}
      {showForm && (
        <DatasetForm isOpen={showForm} onClose={handleCloseForm} datasetId={selectedDatasetId} workspaceId={builder.workspaceId}
          workspaceKey={builder.pickedWorkspace?.key} />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && datasetToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteDataset}
          title={translate('componentProps.dataset.delete.title', 'Delete Dataset')}
          message={translate(
            'componentProps.dataset.delete.confirmation',
            'Are you sure you want to delete the dataset "{name}"? This action cannot be undone.'
          ).replace('{name}', datasetToDelete.name)}
          isLoading={isLoading}
        />
      )}

      {/* Chart semantics (ADMIN): metrics and field setup of the dataset */}
      {isAdmin && semanticsFor !== null && (
        <SemanticsDialog datasetId={semanticsFor} view={{ tab: 'fields' }} onClose={() => setSemanticsFor(null)} onChanged={fetchDatasets} />
      )}

      {/* Query Dialog */}
      {showQueryDialog && selectedDatasetForQuery && (
        <QueryDialog isOpen={showQueryDialog} onClose={handleCloseQueryDialog} dataset={selectedDatasetForQuery} />
      )}
    </div>
  );
};

export default DatasetManagement;
