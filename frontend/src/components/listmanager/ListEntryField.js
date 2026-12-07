import React from 'react';
import { isAutoNumber } from './listEntryValidation';

const ListEntryInput = ({ column, value, inputClass, onChange }) => {
  switch (column.columnType) {
    case 'DATE':
      return (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={column.isRequired && !isAutoNumber(column)}
          className={inputClass}
        />
      );

    case 'BOOLEAN':
      return (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        >
          <option value="">{'Not set'}</option>
          <option value="true">{'Yes'}</option>
          <option value="false">{'No'}</option>
        </select>
      );

    case 'INTEGER':
    case 'DECIMAL':
      return (
        <input
          type="number"
          step={column.columnType === 'DECIMAL' ? '0.01' : '1'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={column.isRequired && !isAutoNumber(column)}
          className={inputClass}
        />
      );

    case 'TEXT':
      return (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={column.isRequired && !isAutoNumber(column)}
          maxLength={column.columnSize || undefined}
          className={inputClass}
        />
      );

    default: // VARCHAR
      return (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={column.isRequired && !isAutoNumber(column)}
          maxLength={column.columnSize || 255}
          pattern={column.validationRegex || undefined}
          className={inputClass}
        />
      );
  }
};

/** One custom-column field of the entry form with its label, error and pattern hints. */
const ListEntryField = ({ column, value, error: hasError, onChange }) => {
  const inputClass = `input w-full ${hasError ? 'input-invalid' : ''}`;
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
        {column.columnName}
        {isAutoNumber(column)
          ? <span className="text-gray-500 font-normal"> (next number when empty)</span>
          : column.isRequired && <span className="text-red-500">*</span>}
      </label>
      <ListEntryInput column={column} value={value} inputClass={inputClass} onChange={onChange} />
      {hasError && (
        <p className="text-red-500 text-xs mt-1">{hasError}</p>
      )}
      {column.validationRegex && !hasError && (
        <p className="text-gray-500 dark:text-gray-400 text-xs mt-1">
          {column.validationMessage || `Pattern: ${column.validationRegex}`}
        </p>
      )}
      {column.columnSize && (
        <p className="text-gray-500 text-xs mt-1">
          Max length: {column.columnSize} characters
        </p>
      )}
    </div>
  );
};

export default ListEntryField;
