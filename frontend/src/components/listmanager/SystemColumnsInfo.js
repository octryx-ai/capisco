import React from 'react';
import { useTranslation } from 'react-i18next';

const SYSTEM_COLUMNS = [
  { name: 'ID', type: 'System', description: 'Auto-increment unique identifier (system, not customizable)' },
  { name: 'Tenant', type: 'System', description: 'Tenant identifier (system)' },
  { name: 'From Date', type: 'System', description: 'Entry valid from date (system)' },
  { name: 'To Date', type: 'System', description: 'Entry valid to date (system)' },
  { name: 'Status', type: 'System', description: 'Entry status (system)' },
  { name: 'Created By', type: 'System', description: 'Created by user (system)' },
  { name: 'Created At', type: 'System', description: 'Creation timestamp (system)' },
  { name: 'Updated By', type: 'System', description: 'Last updated by user (system)' },
  { name: 'Updated At', type: 'System', description: 'Last update timestamp (system)' }
];

/** Read-only overview of the columns every list carries automatically. */
const SystemColumnsInfo = () => {
  const { t } = useTranslation();
  return (
    <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-md">
      <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
        {t('lists.systemColumns', { defaultValue: 'Standard system columns (right side)' })}
      </h4>
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
        {t('lists.systemColumnsHint', { defaultValue: 'These columns are automatically available and cannot be modified:' })}
      </p>
      <div className="flex flex-wrap gap-2">
        {SYSTEM_COLUMNS.map((col, index) => (
          <span
            key={index}
            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
            title={col.description}
          >
            {col.name}
          </span>
        ))}
      </div>
    </div>
  );
};

export default SystemColumnsInfo;
