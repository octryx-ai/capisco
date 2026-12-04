import React from 'react';
import { useTranslation } from 'react-i18next';
import { Save, X } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import { COLUMN_VALIDATION_PATTERNS as regexPatterns } from './columnValidationPatterns';

/** Add/edit form for one custom list column; the parent owns the form state and the save. */
const ColumnForm = ({ formData, setFormData, editingColumn, vocabularies, onSave, onCancel }) => {
  const { t } = useTranslation();
  const columnTypeOptions = listManagementService.getColumnTypeOptions();

  return (
    <div className="mb-6 p-4 border-2 border-dashed border-gray-300 rounded-md bg-gray-50">
      <h5 className="text-md font-medium text-gray-900 mb-4">
        {editingColumn ? t('lists.editColumn', { defaultValue: 'Edit column' }) : t('lists.newColumn', { defaultValue: 'New column' })}
      </h5>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.columnName', { defaultValue: 'Column name' })} *</label>
          <input
            type="text"
            required
            value={formData.columnName}
            onChange={e => setFormData({ ...formData, columnName: e.target.value })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.columnType', { defaultValue: 'Column type' })}</label>
          <select value={formData.columnType} onChange={e => setFormData({ ...formData, columnType: e.target.value })} className="input w-full">
            {columnTypeOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {(formData.columnType === 'VARCHAR' || formData.columnType === 'TEXT') && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.maxLength', { defaultValue: 'Max length' })}</label>
            <input
              type="number"
              value={formData.columnSize}
              onChange={e => setFormData({ ...formData, columnSize: e.target.value })}
              className="input w-full"
              placeholder={t('lists.optional', { defaultValue: 'Optional' })}
            />
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.defaultValue', { defaultValue: 'Default value' })}</label>
          <input
            type="text"
            value={formData.defaultValue}
            onChange={e => setFormData({ ...formData, defaultValue: e.target.value })}
            className="input w-full"
            placeholder={t('lists.optional', { defaultValue: 'Optional' })}
          />
        </div>
      </div>

      {/* Validation Section */}
      <div className="grid grid-cols-1 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.validationRegex', { defaultValue: 'Validation pattern' })}</label>
          <div className="flex space-x-2">
            <input
              type="text"
              value={formData.validationRegex}
              onChange={e => setFormData({ ...formData, validationRegex: e.target.value })}
              className="input flex-1"
              placeholder={t('lists.optional', { defaultValue: 'Optional' })}
            />
            <select
              value=""
              onChange={e => {
                const selectedPattern = regexPatterns.find(p => p.pattern === e.target.value);
                if (selectedPattern) {
                  setFormData({
                    ...formData,
                    validationRegex: selectedPattern.pattern,
                    validationMessage: formData.validationMessage || `Please enter a valid ${selectedPattern.label.toLowerCase()}`
                  });
                }
              }}
              className="input w-32"
            >
              <option value="">{t('lists.regexTemplates', { defaultValue: 'Templates' })}</option>
              {regexPatterns.map((pattern, index) => (
                <option key={index} value={pattern.pattern} title={pattern.description}>
                  {pattern.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {t('lists.validationRegexHint', { defaultValue: 'Enter a regular expression to validate input values' })}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.validationMessage', { defaultValue: 'Validation error message' })}</label>
          <input
            type="text"
            value={formData.validationMessage}
            onChange={e => setFormData({ ...formData, validationMessage: e.target.value })}
            className="input w-full"
            placeholder={t('lists.optional', { defaultValue: 'Optional' })}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {t('lists.validationMessageHint', { defaultValue: 'Shown to whoever types a value the pattern refuses' })}
          </p>
        </div>
      </div>

      {/* Mapping Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 p-4 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-md">
        <div className="md:col-span-2">
          <h6 className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
            {t('lists.fieldMapping', { defaultValue: 'Field mapping for external data matching' })}
          </h6>
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-3">
            {t('lists.fieldMappingHint', { defaultValue: 'Which field of an incoming record this column is compared against.' })}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.mappingField', { defaultValue: 'Mapping field' })}</label>
          <input
            type="text"
            value={formData.mappingField}
            onChange={e => setFormData({ ...formData, mappingField: e.target.value })}
            className="input w-full"
            placeholder={t('lists.mappingFieldPlaceholder', { defaultValue: 'The incoming field name' })}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {t('lists.mappingFieldHint', { defaultValue: 'The name the incoming field carries' })}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.mappingDescription', { defaultValue: 'Mapping description' })}</label>
          <input
            type="text"
            value={formData.mappingDescription}
            onChange={e => setFormData({ ...formData, mappingDescription: e.target.value })}
            className="input w-full"
            placeholder={t('lists.optional', { defaultValue: 'Optional' })}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('lists.mappingDescriptionHint', { defaultValue: 'What this mapping is for' })}</p>
        </div>
      </div>

      {/* Vocabulary Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 p-4 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-md">
        <div className="md:col-span-3">
          <h6 className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">{t('lists.roleAndValues', { defaultValue: 'Role and allowed values' })}</h6>
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-3">
            {t('lists.roleAndValuesHint', {
              defaultValue:
                'A list is matched on its lookup columns and returns its enrichment ones. A column tied to a vocabulary also matches a value spelled differently - a country stored as 840 is found by US and USA too.'
            })}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.ioType', { defaultValue: 'Role' })}</label>
          <select value={formData.ioType} onChange={e => setFormData({ ...formData, ioType: e.target.value })} className="input w-full">
            <option value="CONDITION">{t('lists.ioTypeCondition', { defaultValue: 'Looked up (matched against)' })}</option>
            <option value="ENRICHMENT">{t('lists.ioTypeEnrichment', { defaultValue: 'Returned (given back on a match)' })}</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.vocabulary', { defaultValue: 'Values come from' })}</label>
          <select value={formData.vocabularyId} onChange={e => setFormData({ ...formData, vocabularyId: e.target.value })} className="input w-full">
            <option value="">{t('lists.vocabularyNone', { defaultValue: 'Free text' })}</option>
            {vocabularies.map(vocabulary => (
              <option key={vocabulary.id} value={vocabulary.id}>
                {vocabulary.name}
                {vocabulary.items ? ` (${vocabulary.items})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('lists.referenceMapping', { defaultValue: 'Stored code' })}</label>
          <select
            value={formData.referenceMapping}
            onChange={e => setFormData({ ...formData, referenceMapping: e.target.value })}
            disabled={!formData.vocabularyId}
            className="input w-full"
          >
            <option value="">{t('lists.referenceMappingDefault', { defaultValue: 'Primary code' })}</option>
            <option value="CODE1">CODE1</option>
            <option value="CODE2">CODE2</option>
            <option value="CODE3">CODE3</option>
          </select>
        </div>
      </div>

      <div className="flex items-center space-x-6 mb-4">
        <label className="flex items-center">
          <input
            type="checkbox"
            checked={formData.isRequired}
            onChange={e => setFormData({ ...formData, isRequired: e.target.checked })}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <span className="ml-2 text-sm text-gray-700">{t('lists.requiredField', { defaultValue: 'Required field' })}</span>
        </label>
        <label className="flex items-center">
          <input
            type="checkbox"
            checked={formData.isSearchable}
            onChange={e => setFormData({ ...formData, isSearchable: e.target.checked })}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <span className="ml-2 text-sm text-gray-700">{t('lists.searchable', { defaultValue: 'Searchable' })}</span>
        </label>
      </div>
      <div className="flex space-x-2">
        <button onClick={onSave} disabled={!formData.columnName.trim()} className="btn-primary">
          <Save className="h-4 w-4 mr-2" />
          {editingColumn ? t('lists.updateColumn', { defaultValue: 'Update the column' }) : t('lists.addColumn', { defaultValue: 'Add column' })}
        </button>
        <button onClick={onCancel} className="btn-secondary">
          <X className="h-4 w-4 mr-2" />
          {t('common.cancel', { defaultValue: 'Cancel' })}
        </button>
      </div>
    </div>
  );
};

export default ColumnForm;
