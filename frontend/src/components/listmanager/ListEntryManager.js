import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Plus, ArrowLeft } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import { useConfirm } from '../../context/ConfirmContext';
import { Loading, PageHeader } from '../ui';
import { validateEntryField } from './listEntryValidation';
import ListEntryTable from './ListEntryTable';
import ListEntryFormDialog from './ListEntryFormDialog';

const EMPTY_ENTRY_FORM = { fromDate: '', toDate: '', status: 'ACTIVE', values: {} };

const ListEntryManager = ({ listDefinition, tenantId, onBack, onError, headerExtras = null, notice = null }) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [entries, setEntries] = useState([]);
  const [columns, setColumns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [pagination, setPagination] = useState({
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0
  });

  const [formData, setFormData] = useState(EMPTY_ENTRY_FORM);

  const [validationErrors, setValidationErrors] = useState({});

  useEffect(() => {
    loadColumns();
    loadEntries();
  }, [listDefinition, tenantId, searchTerm, pagination.page]);

  const loadColumns = async () => {
    try {
      const data = await listManagementService.getColumnDefinitions(listDefinition.id);
      setColumns(data || []);
    } catch (error) {
      onError('Failed to load columns: ' + error.message);
    }
  };

  const loadEntries = async () => {
    try {
      setLoading(true);
      const response = await listManagementService.getListEntries(
        listDefinition.id,
        tenantId,
        searchTerm,
        pagination.page,
        pagination.size
      );
      setEntries(response.content || []);
      setPagination(prev => ({
        ...prev,
        totalElements: response.totalElements || 0,
        totalPages: response.totalPages || 0
      }));
    } catch (error) {
      onError('Failed to load entries: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (event) => {
    setSearchTerm(event.target.value);
    setPagination(prev => ({ ...prev, page: 0 }));
  };

  const handlePageChange = (newPage) => {
    setPagination(prev => ({ ...prev, page: newPage }));
  };

  const handleCreate = () => {
    setEditingEntry(null);
    setFormData(EMPTY_ENTRY_FORM);
    setShowForm(true);
  };

  const handleEdit = (entry) => {
    setEditingEntry(entry);
    setFormData({
      fromDate: entry.fromDate || '',
      toDate: entry.toDate || '',
      status: entry.status,
      values: entry.values || {}
    });
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingEntry(null);
    setValidationErrors({});
    setFormData(EMPTY_ENTRY_FORM);
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error('Please fix validation errors before submitting');
      return;
    }

    try {
      const dataToSave = {
        listDefinitionId: listDefinition.id,
        tenantId,
        fromDate: formData.fromDate || null,
        toDate: formData.toDate || null,
        status: formData.status,
        values: formData.values
      };

      if (editingEntry) {
        await listManagementService.updateListEntry(editingEntry.id, dataToSave);
        toast.success('Entry updated successfully');
      } else {
        await listManagementService.createListEntry(dataToSave);
        toast.success('Entry created successfully');
      }

      handleCloseForm();
      loadEntries();
    } catch (error) {
      onError(`Failed to ${editingEntry ? 'update' : 'create'} entry: ` + error.message);
    }
  };

  const handleDelete = async (entry) => {
    if (await confirm({ message: 'Are you sure you want to delete this entry?' })) {
      try {
        await listManagementService.deleteListEntry(entry.id, tenantId);
        toast.success('Entry deleted successfully');
        loadEntries();
      } catch (error) {
        onError('Failed to delete entry: ' + error.message);
      }
    }
  };

  const handleValueChange = (columnName, value) => {
    setFormData(prev => ({
      ...prev,
      values: {
        ...prev.values,
        [columnName]: value
      }
    }));

    // Clear the validation error for this field
    if (validationErrors[columnName]) {
      setValidationErrors(prev => {
        const updated = { ...prev };
        delete updated[columnName];
        return updated;
      });
    }
  };

  const validateForm = () => {
    const errors = {};

    columns.forEach(column => {
      const value = formData.values[column.columnName] || '';
      const error = validateEntryField(column, value);
      if (error) {
        errors[column.columnName] = error;
      }
    });

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Validates as the user types, on top of clearing the stale error.
  const handleFieldChange = (column, newValue) => {
    handleValueChange(column.columnName, newValue);
    const error = validateEntryField(column, newValue);
    if (error) {
      setValidationErrors(prev => ({ ...prev, [column.columnName]: error }));
    } else {
      setValidationErrors(prev => {
        const updated = { ...prev };
        delete updated[column.columnName];
        return updated;
      });
    }
  };

  return (
    <div>
      {/* The compact Capisco header with the way back: "Lists › Product Allowlist" */}
      <PageHeader
        breadcrumb={[{ label: t('lists.breadcrumbRoot', { defaultValue: 'Lists' }), onClick: onBack }]}
        title={listDefinition.name}
        description={listDefinition.description || undefined}
        count={loading ? undefined : pagination.totalElements}
        meta={listDefinition.uniqueIdentifier ? <code className="font-mono">{listDefinition.uniqueIdentifier}</code> : undefined}
        search={{
          value: searchTerm,
          onChange: (value) => handleSearch({ target: { value } }),
          placeholder: t('lists.searchEntries', { defaultValue: 'Search entries...' }),
        }}
      >
        {headerExtras}
        <button type="button" onClick={onBack} className="cx-btn">
          <ArrowLeft size={13} />
          {t('lists.backToLists', { defaultValue: 'All lists' })}
        </button>
        <button type="button" onClick={handleCreate} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {t('lists.addEntry', { defaultValue: 'Add entry' })}
        </button>
      </PageHeader>
      {notice}

      {/* Entries Table */}
      {loading ? (
        <Loading label="Loading entries..." />
      ) : (
        <ListEntryTable
          columns={columns}
          entries={entries}
          searchTerm={searchTerm}
          pagination={pagination}
          onPageChange={handlePageChange}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      )}

      {showForm && (
        <ListEntryFormDialog
          formData={formData}
          setFormData={setFormData}
          columns={columns}
          validationErrors={validationErrors}
          editingEntry={editingEntry}
          onFieldChange={handleFieldChange}
          onSave={handleSave}
          onClose={handleCloseForm}
        />
      )}
    </div>
  );
};

export default ListEntryManager;
