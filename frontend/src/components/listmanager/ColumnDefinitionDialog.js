import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Plus, X } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { listManagementService } from '../../services/listManagementService';
import { useConfirm } from '../../context/ConfirmContext';
import { DialogShell } from '../ui';
import SystemColumnsInfo from './SystemColumnsInfo';
import ColumnForm from './ColumnForm';
import ColumnTable from './ColumnTable';

const EMPTY_COLUMN_FORM = {
  columnName: '',
  columnType: 'VARCHAR',
  columnSize: '',
  isRequired: false,
  defaultValue: '',
  isSearchable: true,
  validationRegex: '',
  validationMessage: '',
  mappingField: '',
  mappingDescription: '',
  ioType: 'CONDITION',
  vocabularyId: '',
  referenceMapping: ''
};

const ColumnDefinitionDialog = ({ isOpen, onClose, listDefinition, onError }) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { translate } = useDynamicTranslation();
  const [columns, setColumns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingColumn, setEditingColumn] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState(EMPTY_COLUMN_FORM);
  // Vocabularies come from the mapping lists and load once per opening, not per column (the countries alone are 251 rows).
  const [vocabularies, setVocabularies] = useState([]);

  useEffect(() => {
    if (isOpen && listDefinition) {
      loadColumns();
      loadVocabularies();
    }
  }, [isOpen, listDefinition]);

  // A missing vocabulary list is no error banner: the picker simply has nothing to offer.
  const loadVocabularies = async () => {
    try {
      setVocabularies(await listManagementService.getVocabularies());
    } catch (error) {
      console.error('Error loading vocabularies:', error);
      setVocabularies([]);
    }
  };

  const loadColumns = async () => {
    try {
      setLoading(true);
      const data = await listManagementService.getColumnDefinitions(listDefinition.id);
      console.log('Loaded columns:', data); // Debug log
      setColumns(data || []);
    } catch (error) {
      console.error('Error loading columns:', error); // Debug log
      onError('Failed to load columns: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData(EMPTY_COLUMN_FORM);
    setEditingColumn(null);
    setShowAddForm(false);
  };

  const handleEdit = column => {
    console.log('Editing column:', column); // Debug log
    setFormData({
      columnName: column.columnName || '',
      columnType: column.columnType || 'VARCHAR',
      columnSize: column.columnSize || '',
      isRequired: column.isRequired || false,
      defaultValue: column.defaultValue || '',
      isSearchable: column.isSearchable !== false,
      validationRegex: column.validationRegex || '',
      validationMessage: column.validationMessage || '',
      mappingField: column.mappingField || '',
      mappingDescription: column.mappingDescription || '',
      // Carried so saving keeps the column in place instead of dropping it to the bottom of its list.
      displayOrder: column.displayOrder,
      ioType: column.ioType || 'CONDITION',
      vocabularyId: column.vocabularyId || '',
      referenceMapping: column.referenceMapping || ''
    });
    setEditingColumn(column);
    setShowAddForm(true);
  };

  const handleSave = async () => {
    console.log('handleSave called with formData:', formData); // Debug log
    console.log('editingColumn:', editingColumn); // Debug log

    try {
      // Validate column name
      const error = listManagementService.validateColumnName(
        formData.columnName,
        columns.filter(col => col.id !== editingColumn?.id)
      );
      if (error) {
        onError(error);
        return;
      }

      const dataToSave = {
        ...formData,
        columnSize: formData.columnSize ? parseInt(formData.columnSize) : null,
        // An empty pick means "no vocabulary", which the backend reads as null.
        vocabularyId: formData.vocabularyId ? parseInt(formData.vocabularyId) : null,
        referenceMapping: formData.vocabularyId ? formData.referenceMapping || null : null
      };

      console.log('dataToSave:', dataToSave); // Debug log

      if (editingColumn) {
        console.log('Updating column with ID:', editingColumn.id); // Debug log
        await listManagementService.updateColumnDefinition(editingColumn.id, dataToSave);
        toast.success('Column updated successfully');
      } else {
        console.log('Creating new column for list:', listDefinition.id); // Debug log
        await listManagementService.createColumnDefinition(listDefinition.id, dataToSave);
        toast.success('Column created successfully');
      }

      resetForm();
      await loadColumns(); // Make sure to wait for reload
    } catch (error) {
      console.error('Error in handleSave:', error); // Debug log
      onError(`Failed to ${editingColumn ? 'update' : 'create'} column: ` + error.message);
    }
  };

  const handleDelete = async column => {
    if (await confirm({ message: `Are you sure you want to delete column "${column.columnName}"? This will also delete all data in this column.` })) {
      try {
        await listManagementService.deleteColumnDefinition(column.id);
        toast.success('Column deleted successfully');
        loadColumns();
      } catch (error) {
        onError('Failed to delete column: ' + error.message);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell onClose={onClose} width="72rem" labelledBy="columndefinitiondialog-dialog-title">
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <h2 id="columndefinitiondialog-dialog-title" className="text-base font-semibold text-gray-900">
            {t('lists.manageColumns', { defaultValue: 'Manage columns' })} - {listDefinition?.name}
          </h2>
          <button onClick={onClose} className="btn-icon">
            <X className="h-6 w-6" />
          </button>
        </div>
        <p className="text-sm text-gray-600 mt-1">
          {t('lists.manageColumnsHint', { defaultValue: 'Configure custom columns for your list. Default system columns are automatically included.' })}
        </p>
      </div>

      <SystemColumnsInfo />

      {/* Custom Columns Section */}
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-lg font-medium text-gray-900">{t('lists.customColumns', { defaultValue: 'Custom columns (left side)' })}</h4>
        <button
          onClick={() => setShowAddForm(true)}
          disabled={showAddForm}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white btn btn-primary focus:outline-none
            focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
        >
          <Plus className="h-4 w-4 mr-2" />
          {t('lists.addColumn', { defaultValue: 'Add column' })}
        </button>
      </div>

      {/* Add/Edit Form */}
      {showAddForm && (
        <ColumnForm
          formData={formData}
          setFormData={setFormData}
          editingColumn={editingColumn}
          vocabularies={vocabularies}
          onSave={handleSave}
          onCancel={resetForm}
        />
      )}

      <ColumnTable columns={columns} onEdit={handleEdit} onDelete={handleDelete} />

      {/* Footer */}
      <div className="mt-6 flex justify-end">
        <button onClick={onClose} className="btn-secondary">
          {t('common.close', { defaultValue: 'Close' })}
        </button>
      </div>
    </DialogShell>
  );
};

export default ColumnDefinitionDialog;
