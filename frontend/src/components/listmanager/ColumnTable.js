import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit, Trash2, GripVertical, Type, Hash, Calendar, ToggleLeft, FileText, Settings } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';

const getColumnTypeIcon = type => {
  switch (type) {
    case 'VARCHAR':
    case 'TEXT':
      return <Type className="h-4 w-4" />;
    case 'INTEGER':
    case 'DECIMAL':
      return <Hash className="h-4 w-4" />;
    case 'DATE':
      return <Calendar className="h-4 w-4" />;
    case 'BOOLEAN':
      return <ToggleLeft className="h-4 w-4" />;
    default:
      return <FileText className="h-4 w-4" />;
  }
};

/** Table of a list's custom columns with their role, vocabulary and mapping. */
const ColumnTable = ({ columns, onEdit, onDelete }) => {
  const { t } = useTranslation();
  const columnTypeOptions = listManagementService.getColumnTypeOptions();

  const getColumnTypeLabel = type => {
    const option = columnTypeOptions.find(opt => opt.value === type);
    return option ? option.label : type;
  };

  return (
    <div className="border border-gray-200 rounded-md overflow-hidden overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.order', { defaultValue: 'Order' })}
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.columnName', { defaultValue: 'Column name' })}
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.columnTypeHeader', { defaultValue: 'Type' })}
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.ioType', { defaultValue: 'Role' })}
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.vocabulary', { defaultValue: 'Values come from' })}
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-left text-xs font-medium"
              style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
            >
              {t('lists.mapping', { defaultValue: 'Mapping' })}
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
        <tbody className="bg-white divide-y divide-gray-200">
          {columns.map((column, index) => (
            <tr key={column.id} className="hover:bg-gray-50">
              <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-900">
                <div className="flex items-center">
                  <GripVertical className="h-4 w-4 text-gray-400 mr-2" />
                  {column.displayOrder || index + 1}
                </div>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                <div className="flex items-center">
                  {getColumnTypeIcon(column.columnType)}
                  <span className="ml-2 text-sm font-medium text-gray-900">{column.columnName}</span>
                </div>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                  {getColumnTypeLabel(column.columnType)}
                </span>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    column.ioType === 'ENRICHMENT' ? 'bg-gray-100 text-gray-800' : 'bg-green-100 text-green-800'
                  }`}
                >
                  {column.ioType === 'ENRICHMENT'
                    ? t('lists.ioTypeEnrichmentShort', { defaultValue: 'Returned' })
                    : t('lists.ioTypeConditionShort', { defaultValue: 'Looked up' })}
                </span>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                {column.vocabularyName ? (
                  <div>
                    <div className="text-gray-900 font-medium">{column.vocabularyName}</div>
                    {column.referenceMapping && <div className="text-gray-500 dark:text-gray-400">{column.referenceMapping}</div>}
                  </div>
                ) : (
                  <span className="text-gray-500 dark:text-gray-400">{t('lists.vocabularyNone', { defaultValue: 'Free text' })}</span>
                )}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                {column.mappingField ? (
                  <div className="text-xs">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 mb-1">
                      {t('lists.linked', { defaultValue: 'Linked' })}
                    </span>
                    <div className="text-gray-900 font-medium" title={column.mappingField}>
                      {column.mappingField}
                    </div>
                    {column.mappingDescription && (
                      <div className="text-gray-500 dark:text-gray-400 text-xs mt-1" title={column.mappingDescription}>
                        {column.mappingDescription.length > 30 ? `${column.mappingDescription.substring(0, 30)}...` : column.mappingDescription}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-gray-500 dark:text-gray-400 text-xs">{t('lists.notLinked', { defaultValue: 'Not linked' })}</span>
                )}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap text-right text-sm font-medium">
                <button onClick={() => onEdit(column)} className="btn btn-link mr-3">
                  <Edit className="h-4 w-4" />
                </button>
                <button onClick={() => onDelete(column)} className="btn btn-link text-error">
                  <Trash2 className="h-4 w-4" />
                </button>
              </td>
            </tr>
          ))}
          {columns.length === 0 && (
            <tr>
              {/* eslint-disable-next-line house/no-loose-chrome -- an empty state fills the table and wants the room */}
              <td colSpan={7} className="px-6 py-12 text-center">
                <div className="text-gray-500 dark:text-gray-400">
                  <Settings className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                  <p className="text-sm">{t('lists.noColumns', { defaultValue: 'No custom columns yet. Add the first one above.' })}</p>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default ColumnTable;
