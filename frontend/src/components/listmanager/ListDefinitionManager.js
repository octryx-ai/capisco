import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Plus, Filter } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import ColumnDefinitionDialog from './ColumnDefinitionDialog';
import ListReleaseDialog from './ListReleaseDialog';
import ListDefinitionFilters from './ListDefinitionFilters';
import ListDefinitionTable from './ListDefinitionTable';
import ListDefinitionFormDialog from './ListDefinitionFormDialog';
import { Loading, PageHeader } from '../ui';
import { useConfirm } from '../../context/ConfirmContext';

const DEFAULT_FILTERS = { status: '', dateFrom: '', dateTo: '', sortBy: 'name', sortDir: 'asc' };

const EMPTY_DEFINITION_FORM = {
  name: '',
  description: '',
  status: 'ACTIVE',
  outputTag: '',
  outputDescription: '',
  matchType: 'ANY'
};

const ListDefinitionManager = ({ tenantId, isAdmin, onListSelect, onError, headerExtras = null, notice = null }) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [listDefinitions, setListDefinitions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingDefinition, setEditingDefinition] = useState(null);
  const [showColumnDialog, setShowColumnDialog] = useState(false);
  const [selectedDefinitionForColumns, setSelectedDefinitionForColumns] = useState(null);
  // Which tenants hold a list: the subscription boundary, managed per list.
  const [selectedDefinitionForReleases, setSelectedDefinitionForReleases] = useState(null);
  const [pagination, setPagination] = useState({
    page: 0,
    size: 12,
    totalElements: 0,
    totalPages: 0
  });

  // Advanced filters
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const [formData, setFormData] = useState(EMPTY_DEFINITION_FORM);

  useEffect(() => {
    if (tenantId === undefined) return;
    loadListDefinitions();
  }, [tenantId, searchTerm, pagination.page, filters]);

  const loadListDefinitions = async () => {
    try {
      setLoading(true);
      const response = await listManagementService.getListDefinitions(tenantId, searchTerm, pagination.page, pagination.size, filters);
      setListDefinitions(response.content || []);
      setPagination(prev => ({
        ...prev,
        totalElements: response.totalElements || 0,
        totalPages: response.totalPages || 0
      }));
    } catch (error) {
      onError('Failed to load list definitions: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = event => {
    setSearchTerm(event.target.value);
    setPagination(prev => ({ ...prev, page: 0 }));
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
    setPagination(prev => ({ ...prev, page: 0 }));
  };

  const clearFilters = () => {
    setFilters({ ...DEFAULT_FILTERS });
    setPagination(prev => ({ ...prev, page: 0 }));
  };

  const handleCreate = () => {
    setEditingDefinition(null);
    setFormData(EMPTY_DEFINITION_FORM);
    setShowForm(true);
  };

  const handleEdit = definition => {
    setEditingDefinition(definition);
    setFormData({
      name: definition.name,
      description: definition.description || '',
      status: definition.status,
      outputTag: definition.outputTag || '',
      outputDescription: definition.outputDescription || '',
      matchType: definition.matchType || 'ANY'
    });
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingDefinition(null);
    setFormData(EMPTY_DEFINITION_FORM);
  };

  const handleSave = async e => {
    e.preventDefault();
    try {
      const dataToSave = { ...formData, tenantId };

      if (editingDefinition) {
        await listManagementService.updateListDefinition(editingDefinition.id, dataToSave);
        toast.success('List definition updated successfully');
      } else {
        await listManagementService.createListDefinition(dataToSave);
        toast.success('List definition created successfully');
      }

      handleCloseForm();
      loadListDefinitions();
    } catch (error) {
      onError(`Failed to ${editingDefinition ? 'update' : 'create'} list definition: ` + error.message);
    }
  };

  const handleDelete = async definition => {
    if (await confirm({ message: `Are you sure you want to delete "${definition.name}"? This will also delete all entries and columns.` })) {
      try {
        await listManagementService.deleteListDefinition(definition.id, tenantId);
        toast.success('List definition deleted successfully');
        loadListDefinitions();
      } catch (error) {
        onError('Failed to delete list definition: ' + error.message);
      }
    }
  };

  const handleManageColumns = definition => {
    setSelectedDefinitionForColumns(definition);
    setShowColumnDialog(true);
  };

  const handleCloseColumnDialog = () => {
    setShowColumnDialog(false);
    setSelectedDefinitionForColumns(null);
    loadListDefinitions();
  };

  const hasActiveFilters = Boolean(filters.status || filters.dateFrom || filters.dateTo || filters.sortBy !== 'name' || filters.sortDir !== 'asc');

  const handlePageChange = newPage => {
    setPagination(prev => ({ ...prev, page: newPage }));
  };

  return (
    <div>
      {/* The compact Capisco header (shared with /workflows): title, count, search, actions */}
      <PageHeader
        title={t('lists.title', { defaultValue: 'List Management' })}
        description={t('lists.definitionsSubtitle', {
          defaultValue: 'Create and manage dynamic lists with custom columns and entries. Open a list to edit its entries.'
        })}
        count={loading ? undefined : pagination.totalElements}
        search={{
          value: searchTerm,
          onChange: value => handleSearch({ target: { value } }),
          placeholder: t('lists.searchDefinitions', { defaultValue: 'Search list definitions...' })
        }}
      >
        {headerExtras}
        <button
          type="button"
          onClick={() => setShowFilters(!showFilters)}
          className="cx-btn"
          aria-pressed={showFilters}
          style={showFilters || hasActiveFilters ? { borderColor: 'var(--cs-accent, #2d72d2)', color: 'var(--cs-accent, #2d72d2)' } : undefined}
        >
          <Filter size={13} />
          {t('lists.filters', { defaultValue: 'Filters' })}
          {hasActiveFilters && <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />}
        </button>
        <button type="button" onClick={handleCreate} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {t('lists.createDefinition', { defaultValue: 'Create List Definition' })}
        </button>
      </PageHeader>
      {notice}

      {showFilters && (
        <ListDefinitionFilters filters={filters} onFilterChange={handleFilterChange} onClear={clearFilters} totalElements={pagination.totalElements} />
      )}

      {loading ? (
        <Loading label="Loading..." />
      ) : listDefinitions.length > 0 ? (
        <ListDefinitionTable
          listDefinitions={listDefinitions}
          isAdmin={isAdmin}
          pagination={pagination}
          onPageChange={handlePageChange}
          onListSelect={onListSelect}
          onManageColumns={handleManageColumns}
          onManageReleases={setSelectedDefinitionForReleases}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      ) : (
        <div className="cx-table-card px-6 py-10 text-center">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">No list definitions found</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-4">
            {searchTerm ? 'Try adjusting your search or filters.' : 'Create your first list definition to get started.'}
          </p>
          {!searchTerm && (
            <button type="button" onClick={handleCreate} className="cx-btn cx-btn--primary">
              <Plus size={13} />
              {t('lists.createDefinition', { defaultValue: 'Create List Definition' })}
            </button>
          )}
        </div>
      )}

      {showForm && (
        <ListDefinitionFormDialog
          formData={formData}
          setFormData={setFormData}
          editingDefinition={editingDefinition}
          onSave={handleSave}
          onClose={handleCloseForm}
        />
      )}

      {selectedDefinitionForReleases && (
        <ListReleaseDialog
          isOpen={true}
          listDefinition={selectedDefinitionForReleases}
          onClose={() => {
            setSelectedDefinitionForReleases(null);
            // A release changes who sees the list, so the table behind it is stale.
            loadListDefinitions();
          }}
        />
      )}

      {showColumnDialog && selectedDefinitionForColumns && (
        <ColumnDefinitionDialog isOpen={showColumnDialog} onClose={handleCloseColumnDialog} listDefinition={selectedDefinitionForColumns} onError={onError} />
      )}
    </div>
  );
};

export default ListDefinitionManager;
