import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, Edit, Trash2, RefreshCw, Database, PlayCircle, AlertCircle, Check } from 'lucide-react';
import { AiOutlineApi } from 'react-icons/ai';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

// Import components
import DataSourceForm from './DataSourceForm';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import TestConnectionModal from './TestConnectionModal';
import DatabaseLogo from './DatabaseLogo';
import ModuleDataSourceBindings from './ModuleDataSourceBindings';
import { PageHeader } from '../../ui';
import '../../ui/capisco-data.css';

const DataSourceManagement = () => {
  // Safely destructure with default empty object to avoid errors
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation('componentDatasource');

  // States
  const [dataSources, setDataSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedDataSourceId, setSelectedDataSourceId] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [dataSourceToDelete, setDataSourceToDelete] = useState(null);
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [dataSourceToTest, setDataSourceToTest] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState({}); // Add connection status state
  const [search, setSearch] = useState('');

  useEffect(() => {
    // Only call setActiveMenu if it exists
    if (setActiveMenu) {
      setActiveMenu('datasources');
    }
    fetchDataSources();
  }, [setActiveMenu]);

  const fetchDataSources = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.get(`${getBackendUrl()}/api/datasources`, { headers: getApiHeaders() });
      setDataSources(response.data);
    } catch (err) {
      console.error('Error fetching data sources:', err);
      setError(translate('componentProps.datasource.error.loading', 'Failed to load data sources.'));
      toast.error(translate('componentProps.datasource.error.loading', 'Failed to load data sources.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddDataSource = () => {
    setSelectedDataSourceId(null);
    setShowForm(true);
  };

  const handleEditDataSource = id => {
    setSelectedDataSourceId(id);
    setShowForm(true);
  };

  const handleCloseForm = (shouldRefresh = false) => {
    setShowForm(false);
    setSelectedDataSourceId(null);
    if (shouldRefresh) {
      fetchDataSources();
    }
  };

  const handleDeleteClick = dataSource => {
    setDataSourceToDelete(dataSource);
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteDataSource = async () => {
    if (!dataSourceToDelete) return;

    setIsLoading(true);
    try {
      await axios.delete(`${getBackendUrl()}/api/datasources/${dataSourceToDelete.id}`, { headers: getApiHeaders() });

      toast.success(translate('componentProps.datasource.deleteSuccess', 'Data source deleted successfully.'));
      setIsDeleteModalOpen(false);
      setDataSourceToDelete(null);
      fetchDataSources();
    } catch (err) {
      console.error('Error deleting data source:', err);
      const msg =
        typeof err?.response?.data === 'string'
          ? err.response.data
          : err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Unknown error';
      toast.error(translate('componentProps.datasource.error.delete', 'Error deleting data source: {message}').replace('{message}', msg));
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = dataSource => {
    setDataSourceToTest(dataSource);
    setIsTestModalOpen(true);
  };

  // Helper function to display driver types nicely
  const formatDriverType = dataSource => {
    // Check for external database (API)
    if (isExternalDatabase(dataSource)) {
      return 'API';
    }
    if (dataSource.sourceType === 'DYNAMODB') return 'DynamoDB';
    if (dataSource.sourceType === 'REDIS') return 'Redis';

    const driverClass = dataSource.driverClass;
    if (!driverClass) return 'Unknown';

    const driverLower = driverClass.toLowerCase();
    if (driverLower.includes('mysql')) return 'MySQL';
    if (driverLower.includes('postgresql')) return 'PostgreSQL';
    if (driverLower.includes('sqlserver')) return 'SQL Server';
    if (driverLower.includes('oracle')) return 'Oracle';
    if (driverLower.includes('db2')) return 'DB2';
    if (driverLower.includes('h2')) return 'H2';

    // Get the last part of the class name
    const parts = driverClass.split('.');
    return parts[parts.length - 1];
  };

  // Helper function to check if datasource is external database
  const isExternalDatabase = dataSource => {
    return dataSource.sourceType === 'EXTERNAL_DATABASE';
  };

  // Add function to check connection status for all data sources
  const checkConnectionStatuses = useCallback(async () => {
    const statuses = {};

    for (const ds of dataSources) {
      try {
        const response = await axios.post(
          `${getBackendUrl()}/api/datasources/${ds.id}/test-connection`,
          { useStoredCredentials: true },
          { headers: getApiHeaders() }
        );
        statuses[ds.id] = response.data.success;
      } catch (err) {
        console.error(`Error checking connection for ${ds.name}:`, err);
        statuses[ds.id] = false;
      }
    }

    setConnectionStatus(statuses);
  }, [dataSources, getBackendUrl, getApiHeaders]);

  // Check connection statuses when data sources are loaded
  useEffect(() => {
    if (dataSources.length > 0 && !isLoading) {
      checkConnectionStatuses();
    }
  }, [dataSources, isLoading, checkConnectionStatuses]);

  const term = search.trim().toLowerCase();
  const visible = term
    ? dataSources.filter(ds =>
        [ds.name, ds.database, ds.host, ds.baseUrl, formatDriverType(ds)].some(v =>
          String(v || '')
            .toLowerCase()
            .includes(term)
        )
      )
    : dataSources;

  const statusBadge = ds => {
    if (connectionStatus[ds.id] === undefined) {
      return <span className="cx-badge">{translate('componentProps.datasource.status.unknown', 'Unknown')}</span>;
    }
    return connectionStatus[ds.id] ? (
      <span className="cx-badge cx-badge--ok">
        <Check size={11} aria-hidden="true" /> {translate('componentProps.datasource.status.connected', 'Connected')}
      </span>
    ) : (
      <span className="cx-badge data-management-badge--danger">
        <AlertCircle size={11} aria-hidden="true" /> {translate('componentProps.datasource.status.error', 'Error')}
      </span>
    );
  };

  return (
    <div className="data-management-stack">
      <PageHeader
        title={translate('componentProps.datasource.title', 'Data Sources')}
        description="Configure database and API connections used by datasets, workflows, and modules."
        count={isLoading && !dataSources.length ? undefined : dataSources.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: translate('dataSources.search', 'Search data sources')
        }}
      >
        <button
          type="button"
          onClick={fetchDataSources}
          disabled={isLoading}
          className="cx-btn cx-btn--icon"
          title={translate('componentProps.datasource.refreshButton', 'Refresh')}
          aria-label={translate('componentProps.datasource.refreshButton', 'Refresh')}
        >
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
        </button>
        <button type="button" onClick={handleAddDataSource} disabled={isLoading} className="cx-btn cx-btn--primary">
          <Plus size={13} /> {translate('componentProps.datasource.addButton', 'Add Data Source')}
        </button>
      </PageHeader>

      {error && (
        <div className="data-management-notice data-management-notice--error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Data Source List */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table">
            <colgroup>
              <col style={{ width: '27%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '19%' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '104px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentProps.datasource.table.name', 'Name')}</th>
                <th scope="col">{translate('componentProps.datasource.table.type', 'Type')}</th>
                <th scope="col">{translate('componentProps.datasource.table.database', 'Database')}</th>
                <th scope="col">{translate('componentProps.datasource.table.host', 'Host')}</th>
                <th scope="col">{translate('componentProps.datasource.table.status', 'Status')}</th>
                <th scope="col">
                  <span className="sr-only">{translate('componentProps.datasource.table.actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !dataSources.length ? (
                <tr className="data-management-empty-row">
                  <td colSpan="6" className="data-management-empty">
                    <div className="data-management-empty__text">{translate('componentProps.datasource.loading', 'Loading data sources...')}</div>
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr className="data-management-empty-row">
                  <td colSpan="6" className="data-management-empty">
                    <div className="data-management-empty__title">{translate('componentProps.datasource.noFound', 'No data sources found.')}</div>
                    <div className="data-management-empty__text">
                      {term
                        ? translate('dataSources.noMatch', 'Nothing matches the search.')
                        : translate('dataSources.emptyHint', 'Add a database or API connection; datasets, workflows and modules read through it.')}
                    </div>
                  </td>
                </tr>
              ) : (
                visible.map(ds => (
                  <tr key={ds.id}>
                    <td>
                      <div className="data-management-namecell">
                        <Database size={14} aria-hidden="true" />
                        <span className="cx-table__name" title={ds.name}>
                          {ds.name}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="data-management-namecell">
                        {isExternalDatabase(ds) ? <AiOutlineApi size={14} aria-hidden="true" /> : <DatabaseLogo driverClass={ds.driverClass} size="small" />}
                        <span className="data-management-truncate">{formatDriverType(ds)}</span>
                      </div>
                    </td>
                    <td>
                      {isExternalDatabase(ds) ? (
                        <span className="data-management-truncate" title={ds.externalDatabaseName || ds.database}>
                          External Database: {ds.externalDatabaseName || ds.database}
                        </span>
                      ) : ds.sourceType === 'DYNAMODB' ? (
                        // DynamoDB has no database, only tables.
                        <span className="data-management-muted">{translate('componentProps.datasource.table.tables', 'Tables')}</span>
                      ) : ds.sourceType === 'REDIS' ? (
                        <span className="data-management-muted">{ds.database || '—'}</span>
                      ) : (
                        <span className="data-management-truncate">
                          {ds.database}
                          {ds.schema ? `.${ds.schema}` : ''}
                        </span>
                      )}
                    </td>
                    <td>
                      {isExternalDatabase(ds) ? (
                        <span className="data-management-mono data-management-truncate" title={ds.baseUrl}>
                          {ds.baseUrl}
                        </span>
                      ) : (
                        <span className="data-management-mono data-management-truncate">
                          {ds.host}
                          {ds.port ? `:${ds.port}` : ''}
                        </span>
                      )}
                    </td>
                    <td>{statusBadge(ds)}</td>
                    <td>
                      <div className="cx-table__actions" style={{ width: '100%' }}>
                        <button
                          type="button"
                          onClick={() => handleTestConnection(ds)}
                          title={translate('componentProps.datasource.form.test', 'Test Connection')}
                          aria-label={translate('componentProps.datasource.form.test', 'Test Connection')}
                          className="cx-btn cx-btn--icon"
                        >
                          <PlayCircle size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditDataSource(ds.id)}
                          title={translate('componentProps.datasource.form.update', 'Update')}
                          aria-label={translate('componentProps.datasource.form.update', 'Update')}
                          className="cx-btn cx-btn--icon"
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(ds)}
                          title={translate('deletebutton', 'Delete')}
                          aria-label={translate('deletebutton', 'Delete')}
                          className="cx-btn cx-btn--icon cx-btn--danger"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Which module reads which of the data sources above */}
      <ModuleDataSourceBindings dataSources={dataSources} />

      {/* Data Source Form Modal */}
      {showForm && <DataSourceForm isOpen={showForm} onClose={handleCloseForm} dataSourceId={selectedDataSourceId} />}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && dataSourceToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteDataSource}
          title={translate('componentProps.datasource.deleteTitle', 'Delete Data Source')}
          message={translate(
            'componentProps.datasource.deleteMessage',
            'Are you sure you want to delete the data source "{name}"? This action cannot be undone.'
          ).replace('{name}', dataSourceToDelete.name)}
          isLoading={isLoading}
        />
      )}

      {/* Test Connection Modal */}
      {isTestModalOpen && dataSourceToTest && (
        <TestConnectionModal isOpen={isTestModalOpen} onClose={() => setIsTestModalOpen(false)} dataSource={dataSourceToTest} />
      )}
    </div>
  );
};

export default DataSourceManagement;
