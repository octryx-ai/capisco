/** The default id column of a list: numbered by the server when it is left empty. */
export const isAutoNumber = column => column?.mappingField === 'entry_id';

/** Checks one entry value against its column's required flag, pattern and size; returns the message or null. */
export const validateEntryField = (column, value) => {
  if (column.isRequired && !isAutoNumber(column) && (!value || value.trim() === '')) {
    return `${column.columnName} is required`;
  }

  if (value && column.validationRegex && column.validationRegex.trim() !== '') {
    try {
      const regex = new RegExp(column.validationRegex);
      if (!regex.test(value)) {
        return column.validationMessage || `Invalid format for ${column.columnName}`;
      }
    } catch (error) {
      return `Invalid regex pattern for ${column.columnName}`;
    }
  }

  if (value && column.columnSize && value.length > column.columnSize) {
    return `${column.columnName} exceeds maximum length of ${column.columnSize} characters`;
  }

  return null;
};
