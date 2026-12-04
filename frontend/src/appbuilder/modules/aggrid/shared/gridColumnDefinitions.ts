import i18next from 'i18next';
import { resolveI18n } from '../../../utils/textResolve';
import { uiLocale } from '../../../../utils/intlLocale';

import { ColumnConfig, ColumnFilter } from './types';
import { iso3ToIso2Map } from './constants';
import { ALPHA3_TO_ALPHA2 } from '../../../components/country/countryCodeConversion';

/**
 * Format cell values based on column configuration
 */
export const formatValue = (params: any, columnConfigs: Record<string, ColumnConfig>): string => {
  const { value, column } = params;
  if (value == null) return '';
  
  // Get column config
  const config: Partial<ColumnConfig> = columnConfigs[column.colId] || {};
  const format = (config.format as string) || (config.dataType as string) || 'string';
  
  switch (format) {
    case 'number':
      return typeof value === 'number' ? value.toLocaleString() : String(value);
    case 'currency':
      // The currency is never assumed: without a configured code the amount shows as a number.
      return typeof value === 'number' ? (config.currencyCode
        ? new Intl.NumberFormat(uiLocale(), { style: 'currency', currency: config.currencyCode }).format(value)
        : new Intl.NumberFormat(uiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)) : String(value);
    case 'date':
      try {
        const date = value instanceof Date ? value : new Date(value);
        return new Intl.DateTimeFormat(uiLocale()).format(date);
      } catch (e) {
        return String(value);
      }
    case 'timestamp':
    case 'datetime':
      try {
        const date = value instanceof Date ? value : new Date(value);
        return new Intl.DateTimeFormat(uiLocale(), {
          year: 'numeric', 
          month: '2-digit', 
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }).format(date);
      } catch (e) {
        return String(value);
      }
    case 'percent':
      return typeof value === 'number' ? 
        new Intl.NumberFormat(uiLocale(), { style: 'percent', maximumFractionDigits: 2 }).format(value / 100) : String(value);
    default:
      return String(value);
  }
};

/**
 * Convert a country code to ISO 3166-1 alpha-2 format
 */
export const normalizeCountryCode = (code: string): string | null => {
  const valueStr = code.toString().trim();
  
  // Handle different country code formats
  if (/^\d{3}$/.test(valueStr)) {
    // ISO 3166-1 numeric code (e.g. 784)
    return iso3ToIso2Map[valueStr] || null;
  } else if (valueStr.length === 2) {
    // ISO 3166-1 alpha-2 (e.g. DE)
    return valueStr.toUpperCase();
  } else if (valueStr.length === 3 && !/^\d+$/.test(valueStr)) {
    // ISO 3166-1 alpha-3 (e.g. FRA).
    return ALPHA3_TO_ALPHA2[valueStr.toUpperCase()] || null;
  }
  
  return null;
};

/**
 * Convert a country code to a flag emoji
 */
export const countryCodeToFlag = (code: string): string => {
  if (!code || code.length !== 2) return '';
  
  // Convert to regional indicator symbols
  const offset = 127397; // Difference between ASCII 'A' and regional indicator symbol 'A'
  return String.fromCodePoint(...code.split('').map((c: string) => c.charCodeAt(0) + offset));
};

/**
 * Parse column configurations from properties
 */
export const parseColumnConfigs = (configString?: string): Record<string, ColumnConfig> => {
  try {
    if (configString) {
      return JSON.parse(configString);
    }
  } catch (e) {
    console.error("Error parsing column configs:", e);
  }
  return {};
};

/**
 * Get column type from configuration or detected type
 */
export const getColumnType = (
  column: string, 
  columnConfigs: Record<string, ColumnConfig>,
  columnDataTypes: Record<string, string>
): string => {
  // First check the format in column config
  if (columnConfigs[column]?.format) {
    return columnConfigs[column].format as string;
  }
  
  // Then check the detected data type
  if (columnConfigs[column]?.dataType) {
    return columnConfigs[column].dataType as string;
  }
  
  // Fallback to detected type in state
  if (columnDataTypes[column]) {
    return columnDataTypes[column];
  }
  
  // Default to string if no type is detected
  return 'string';
};

/** Same required-template contract for validation hints and field selection. */
export const requiredFilterTemplates = (filters: ColumnFilter[] = [], enforceRequired = true): ColumnFilter[] => {
  const enabled = filters.filter(filter => filter.enabled !== false);
  const explicit = enabled.filter(filter => filter.required);
  return explicit.length ? explicit : enforceRequired ? enabled : [];
};

/**
 * Create a date filter comparator function
 */
export const createDateFilterComparator = () => {
  return (filterLocalDateAtMidnight: Date, cellValue: any): number => {
    if (!cellValue) return -1;
    
    try {
      // Handle various date formats
      let cellDate: Date;
      
      if (cellValue instanceof Date) {
        cellDate = cellValue;
      } else if (typeof cellValue === 'string') {
        // Support for European date formats (DD.MM.YYYY)
        if (/^\d{1,2}\.\d{1,2}\.\d{4}/.test(cellValue)) {
          const parts = cellValue.split('.');
          const day = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10) - 1; // months are 0-based
          const year = parseInt(parts[2], 10);
          cellDate = new Date(year, month, day);
        } else {
          cellDate = new Date(cellValue);
        }
      } else {
        cellDate = new Date(String(cellValue));
      }
      
      // Check if cell date is valid
      if (isNaN(cellDate.getTime())) return -1;
      
      // Compare both dates without time
      const cellDateWithoutTime = new Date(
        cellDate.getFullYear(),
        cellDate.getMonth(),
        cellDate.getDate()
      );
      
      // Perform comparison
      if (cellDateWithoutTime < filterLocalDateAtMidnight) {
        return -1;
      } else if (cellDateWithoutTime > filterLocalDateAtMidnight) {
        return 1;
      }
      return 0;
    } catch (e) {
      console.error('Error in the date comparator:', e);
      return -1;
    }
  };
};

/**
 * Create a timestamp filter comparator function that properly compares dates with time
 */
export const createTimestampFilterComparator = () => {
  return (filterLocalDate: Date, cellValue: any): number => {
    if (!cellValue) return -1;
    
    let cellDate: Date;
    if (cellValue instanceof Date) {
      cellDate = cellValue;
    } else {
      cellDate = new Date(cellValue);
    }
    
    if (isNaN(cellDate.getTime())) return -1;
    
    const filterTime = filterLocalDate.getTime();
    const cellTime = cellDate.getTime();
    
    if (cellTime < filterTime) {
      return -1;
    } else if (cellTime > filterTime) {
      return 1;
    }
    return 0;
  };
};

/**
 * Check if value is a valid date
 */
export const isValidDate = (value: any): boolean => {
  if (!value) return false;
  const date = value instanceof Date ? value : new Date(value);
  return !isNaN(date.getTime());
};

/**
 * Detect column data types from sample data
 */
export const detectColumnDataTypes = (data: any[]): Record<string, string> => {
  if (!data || data.length === 0) return {};
  
  const types: Record<string, string> = {};
  const sample = data[0];
  
  // Go through available columns and analyze data types
  Object.keys(sample).forEach(column => {
    // Get a non-null value for type detection
    const nonNullValue = data.find(row => row[column] != null)?.[column];
    if (nonNullValue === undefined) {
      types[column] = 'string'; // Default to string if no non-null values
      return;
    }
    
    // Special case for ID_DATE fields - treat as date by default
    const columnLowerCase = column.toLowerCase();
    if (columnLowerCase === 'id_date') {
      types[column] = 'date';
      return;
    }
    
    // Check if value is a string that matches date format
    if (typeof nonNullValue === 'string') {
      // Only ISO-like text is a date. Locale-formatted text such as "03.11.2026"
      // is already display text (often a server-side formatDateTime) and stays a
      // string: re-parsing it would read it month-first (11 March).
      const dateFormats = [
        /^\d{4}-\d{2}-\d{2}$/, // YYYY-MM-DD
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/ // ISO date with time
      ];
      
      // Check if it's a timestamp format (contains date and time with seconds/milliseconds)
      const isTimestamp = 
        /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(nonNullValue) || // ISO format with T
        /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(nonNullValue) ||  // ISO format with space
        nonNullValue.includes('Z') || // UTC indicator
        nonNullValue.includes('+') || // Timezone offset
        (nonNullValue.length > 19 && /\.\d{3}/.test(nonNullValue)); // Has milliseconds

      // Check if it's a datetime format (contains date and time but not necessarily seconds)
      const isDatetime = 
        /\d{2}:\d{2}/.test(nonNullValue) || 
        nonNullValue.includes('T') || 
        /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(nonNullValue);
      
      // Special case checks for field names that should be treated as specific types
      const isTimestampField = columnLowerCase.endsWith('_timestamp') || 
                             columnLowerCase.includes('timestamp');
      
      const isDateField = columnLowerCase.endsWith('_date') ||
                         columnLowerCase.startsWith('date_') ||
                         columnLowerCase === 'date';
                         
      const isDateTimeField = columnLowerCase.endsWith('_datetime') ||
                            columnLowerCase.includes('datetime');
      
      if (dateFormats.some(format => format.test(nonNullValue))) {
        if (isTimestampField || (isTimestamp && !isDateField)) {
          types[column] = 'timestamp';
        }
        else if (isDateTimeField || isDatetime) {
          types[column] = 'datetime';
        } else {
          types[column] = 'date';
        }
        return;
      }
    }
    
    // Determine type based on JavaScript typeof
    switch (typeof nonNullValue) {
      case 'number':
        types[column] = 'number';
        break;
      case 'boolean':
        types[column] = 'boolean';
        break;
      default:
        types[column] = 'string';
    }
  });
  
  return types;
};

/**
 * Display name of a column in filter chips, dialogs and lists: the filter template's label, else the configured column
 * title, else the raw name. The filter picker resolves the same way, so users see one alias everywhere.
 */
export const resolveColumnDisplayName = (
  column: string,
  filterTemplates?: Array<{ column: string; label?: string }> | null,
  columnConfigs?: Record<string, Partial<ColumnConfig>> | null
): string => {
  const template = (filterTemplates || []).find(t => t.column === column);
  if (template?.label) return resolveI18n(template.label,i18next.t.bind(i18next));
  const title = (columnConfigs as any)?.[column]?.title;
  return resolveI18n(title || column,i18next.t.bind(i18next));
};
// @ts-nocheck
