import { referenceItem, referenceLabel } from '../../utils/referencePresentation';
import { TableRow, TableStyle, TableColumnGroup, ValueType, RowVariable, ConcatenationSettings } from './types';
import { findMappingItem, loadMappingItems } from '../../services/mappingListCache';
import { textOnBackground } from '../../utils/contrast';
import { translate } from '../../utils/translate';
import { currencyAmountText } from '../../utils/currencyAmount';
import { uiLocale } from '../../../utils/intlLocale';

// Parse rows from JSON string
export const parseRows = (rowsJson?: string): TableRow[] => {
  if (!rowsJson) return [];
  try {
    const parsed = JSON.parse(rowsJson);
    // Ensure backward compatibility by converting old format to new format
    return parsed.map((row: any) => {
      // If row has a value property but no variables, convert it
      if (row.value && !row.variables) {
        return {
          ...row,
          variables: [
            {
              id: `var-${Date.now()}`,
              name: row.value.replace('$var.', ''),
              valueType: row.valueType || 'text',
              formatting: row.formatting
            }
          ],
          concatenation: undefined
        };
      }
      return row;
    });
  } catch (e) {
    console.error('Error parsing rows:', e);
    return [];
  }
};

// Parse style from JSON string
export const parseStyle = (styleJson?: string): TableStyle => {
  const defaultStyle: TableStyle = {
    headerBackgroundColor: '#f9fafb',
    headerTextColor: '#4a5058',
    rowBackgroundColor: '#ffffff',
    rowAlternateBackgroundColor: '#f3f4f6',
    borderColor: '#e8e9ec',
    width: '100%',
    maxHeight: '400px',
    minRowHeight: '48px',
    fontSize: '14px',
    labelFontSize: '14px',
    valueFontSize: '14px',
    labelHeaderTitle: 'Field',
    valueHeaderTitle: 'Value',
    showHeader: true,
    tableTitle: '',
    showTitle: true,
    headerFormatMode: 'default',
    titleIcon: '',
    titleIconColor: '#4a5058',
    columns: 1,
    columnGroups: []
  };

  if (!styleJson) return defaultStyle;

  try {
    const parsed = JSON.parse(styleJson);
    return { ...defaultStyle, ...parsed };
  } catch (e) {
    console.error('Error parsing style:', e);
    return defaultStyle;
  }
};

// --- Multi-column grid (label/value column pairs) ----------------------------

export const MAX_TABLE_COLUMNS = 6;

// Determine the number of column pairs robustly; anything invalid falls back to 1.
export const getColumnCount = (columns?: number): number => {
  const parsed = typeof columns === 'number' ? columns : parseInt(String(columns ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return Math.min(Math.floor(parsed), MAX_TABLE_COLUMNS);
};

// Column index of a row: a missing/invalid value -> column 0.
// Values that are too large are clamped to the last existing column, so that
// no row becomes invisible when "columns" is reduced.
export const getRowColumnIndex = (row: TableRow, columnCount: number): number => {
  const raw = row?.column;
  const parsed = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.min(Math.floor(parsed), columnCount - 1);
};

// Distributes the rows across the column pairs and returns a rectangular
// grid: one entry per column per grid row, missing entries are null.
// Columns of unequal length are therefore normal - the gaps sit at the end.
export const buildColumnGrid = (rows: TableRow[], columns?: number): (TableRow | null)[][] => {
  const columnCount = getColumnCount(columns);
  const buckets: TableRow[][] = Array.from({ length: columnCount }, () => []);

  (rows || []).forEach(row => {
    buckets[getRowColumnIndex(row, columnCount)].push(row);
  });

  const rowCount = buckets.reduce((max, bucket) => Math.max(max, bucket.length), 0);

  return Array.from({ length: rowCount }, (_, rowIndex) => buckets.map(bucket => (rowIndex < bucket.length ? bucket[rowIndex] : null)));
};

// Prepares the group header row: spans are clamped to the available column
// pairs, and a remainder without a header is added as an empty group
// (otherwise the header row would be narrower than the table).
export const resolveColumnGroups = (groups: TableColumnGroup[] | undefined, columns?: number): TableColumnGroup[] => {
  if (!groups || groups.length === 0) {
    return [];
  }

  const columnCount = getColumnCount(columns);
  const resolved: TableColumnGroup[] = [];
  let used = 0;

  for (const group of groups) {
    if (used >= columnCount) {
      break;
    }
    const rawSpan = typeof group?.span === 'number' ? group.span : parseInt(String(group?.span ?? ''), 10);
    const span = Number.isFinite(rawSpan) && rawSpan >= 1 ? Math.floor(rawSpan) : 1;
    const clamped = Math.min(span, columnCount - used);
    resolved.push({ label: group?.label ?? '', span: clamped });
    used += clamped;
  }

  if (resolved.length === 0) {
    return [];
  }

  if (used < columnCount) {
    resolved.push({ label: '', span: columnCount - used });
  }

  return resolved;
};

// Replace variables in a string with values from data object
export const replaceVariables = (template: string, data: any): string => {
  if (!template || !data) return template || '';

  // Replace $var.property references
  return template.replace(/\$var\.([a-zA-Z0-9_]+)/g, (match, property) => {
    if (data[property] === undefined || data[property] === null) {
      return '';
    }
    return String(data[property]);
  });
};

// Format a value based on its type and formatting options
export const formatValue = async (value: string, variable: RowVariable, data: any): Promise<string> => {
  if (!value) return '';

  // First replace any variables in the value
  const replacedValue = replaceVariables(value, data);

  // Apply mapping if mappingListId is present
  let mappedValue = replacedValue;
  if (variable.mappingListId) {
    const items = await loadMappingItems(variable.mappingListId);
    const item = variable.referencePresentation ? referenceItem(items, replacedValue, variable.referenceLookup) : findMappingItem(items, replacedValue);
    if (item) {
      // With a display template the raw and resolved values are combined,
      // e.g. "${displayValue} (${sourceValue}, ${textValue})" - as with the
      // table columns. Without a template the resolved value is used as is.
      mappedValue = variable.displayFormat
        ? variable.displayFormat
            .split('${sourceValue}')
            .join(replacedValue)
            .split('${displayValue}')
            .join(item.displayValue ?? '')
            .split('${textValue}')
            .join(item.textValue ?? '')
        : variable.referencePresentation
          ? referenceLabel(replacedValue, item, variable.referenceLabel)
          : item.displayValue || replacedValue;
    }
  }

  switch (variable.valueType) {
    case 'number': {
      try {
        const precision = variable.formatting?.number;
        if (precision?.numberPrecision === 'currency')
          return currencyAmountText(mappedValue, { ...precision, numberLocale: precision.locale }, data, uiLocale());
        const num = parseFloat(mappedValue);
        if (isNaN(num)) return mappedValue;

        const formatting = variable.formatting?.number || {};
        // Apply formatting
        const options: Intl.NumberFormatOptions = {};

        // Set decimal places
        if (formatting.decimals !== undefined) {
          options.minimumFractionDigits = formatting.decimals;
          options.maximumFractionDigits = formatting.decimals;
        }

        // Format the number
        let result =
          formatting.useThousandSeparator !== false ? num.toLocaleString(formatting.locale || uiLocale(), options) : num.toFixed(formatting.decimals || 0);

        // Add prefix/suffix
        if (formatting.prefix) {
          result = formatting.prefix + result;
        }
        if (formatting.suffix) {
          result = result + formatting.suffix;
        }

        return result;
      } catch (e) {
        console.error('Error formatting number:', e);
        return mappedValue;
      }
    }

    case 'date': {
      try {
        const date = new Date(mappedValue);
        if (isNaN(date.getTime())) return mappedValue;

        const formatting = variable.formatting?.date || {};
        const locale = formatting.locale || uiLocale();

        if (formatting.format) {
          // Use built-in date formatting options based on format string
          const options: Intl.DateTimeFormatOptions = {};

          if (formatting.format.includes('year')) options.year = 'numeric';
          if (formatting.format.includes('month')) options.month = formatting.format.includes('long') ? 'long' : '2-digit';
          if (formatting.format.includes('day')) options.day = '2-digit';

          return date.toLocaleDateString(locale, options);
        }

        // Default format
        return date.toLocaleDateString(locale);
      } catch (e) {
        console.error('Error formatting date:', e);
        return mappedValue;
      }
    }

    case 'datetime': {
      try {
        const date = new Date(mappedValue);
        if (isNaN(date.getTime())) return mappedValue;

        const formatting = variable.formatting?.date || {};
        const locale = formatting.locale || uiLocale();

        // Default datetime format
        return date.toLocaleString(locale);
      } catch (e) {
        console.error('Error formatting datetime:', e);
        return mappedValue;
      }
    }

    case 'timestamp': {
      try {
        // Handle Unix timestamps (seconds)
        // JDBC returns ISO strings as well as numeric epochs. parseInt on
        // "2026-10-08T..." silently interpreted the year as Unix seconds.
        const numeric = /^-?\d+(?:\.\d+)?$/.test(String(mappedValue).trim());
        const epoch = numeric ? Number(mappedValue) : null;
        const date = epoch === null ? new Date(mappedValue) : new Date(Math.abs(epoch) < 10000000000 ? epoch * 1000 : epoch);
        if (isNaN(date.getTime())) return '';

        const formatting = variable.formatting?.date || {};
        const locale = formatting.locale || uiLocale();

        // Default timestamp format (same as datetime)
        return date.toLocaleString(locale);
      } catch (e) {
        console.error('Error formatting timestamp:', e);
        return mappedValue;
      }
    }

    case 'boolean': {
      const boolValue = mappedValue.toLowerCase();
      return boolValue === 'true' || boolValue === '1' || boolValue === 'yes' ? translate('widget.yes', 'Yes') : translate('widget.no', 'No');
    }

    default:
      return mappedValue;
  }
};

// Calculate color for number value based on range
export const calculateColorFromRange = (value: number, min: number, max: number, startColor: string, endColor: string): string => {
  // Ensure the value is within range
  const boundedValue = Math.min(Math.max(value, min), max);

  // Calculate percentage of the range
  const range = max - min;
  const percentage = range !== 0 ? (boundedValue - min) / range : 0;

  // Convert hex colors to RGB
  const startRGB = hexToRgb(startColor);
  const endRGB = hexToRgb(endColor);

  if (!startRGB || !endRGB) {
    return startColor; // Fallback
  }

  // Interpolate between the colors
  const r = Math.round(startRGB.r + percentage * (endRGB.r - startRGB.r));
  const g = Math.round(startRGB.g + percentage * (endRGB.g - startRGB.g));
  const b = Math.round(startRGB.b + percentage * (endRGB.b - startRGB.b));

  return `rgb(${r}, ${g}, ${b})`;
};

// Helper to convert hex color to RGB
const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, (m, r, g, b) => r + r + g + g + b + b);

  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      }
    : null;
};

// Get value type based on variable name
export const getValueTypeFromVariableName = (variableName: string): ValueType | null => {
  const lowerName = variableName.toLowerCase();

  if (lowerName.includes('date') || lowerName.includes('time')) {
    return 'datetime';
  } else if (lowerName.includes('amount') || lowerName.includes('price') || lowerName.includes('total') || lowerName.includes('qty')) {
    return 'number';
  } else if (lowerName.includes('email')) {
    return 'email';
  } else if (lowerName.includes('phone')) {
    return 'phone';
  } else if (lowerName.includes('url') || lowerName.includes('link')) {
    return 'link';
  } else if (lowerName.includes('status') || lowerName.includes('type') || lowerName.includes('category')) {
    return 'badge';
  } else if (lowerName.includes('progress') || lowerName.includes('percent')) {
    return 'progress';
  } else if (lowerName.includes('country')) {
    return 'flag';
  } else if (lowerName.includes('image') || lowerName.includes('photo')) {
    return 'image';
  }

  return null;
};

// Concatenate variable values based on concatenation settings
export const concatenateVariables = async (variables: RowVariable[], data: any, settings?: ConcatenationSettings): Promise<string> => {
  if (!variables || variables.length === 0) return '';

  // Format each variable value
  const formattedValues = [];
  for (const variable of variables) {
    const rawValue = data[variable.name];
    if (rawValue === undefined || rawValue === null) {
      formattedValues.push('');
    } else {
      const formattedValue = await formatValue(String(rawValue), variable, data);
      formattedValues.push(formattedValue);
    }
  }

  // Apply concatenation settings
  const separator = settings?.separator || ' ';
  const prefix = settings?.prefix || '';
  const suffix = settings?.suffix || '';

  return prefix + formattedValues.join(separator) + suffix;
};

// Interface for mapped value with styling information
export interface MappedValueResult {
  displayValue: string;
  iconName?: string;
  iconColor?: string;
  backgroundColor?: string;
  textColor?: string;
}

/*
 * Loading and lookup come from the shared access in services/mappingListCache.
 * Up to this point there was a cache and a lookup of our own here - the third
 * version of the same thing.
 */
export const applyMapping = async (value: string, mappingListId: string): Promise<string> => {
  try {
    const items = await loadMappingItems(mappingListId);
    const matchingItem = findMappingItem(items, value);
    if (matchingItem) {
      return matchingItem.displayValue || value;
    }

    return value;
  } catch (error) {
    console.error('Error applying mapping:', error);
    return value;
  }
};

// Apply mapping list transformation with full styling information
export const applyMappingWithStyling = async (value: string, mappingListId: string): Promise<MappedValueResult> => {
  try {
    const items = await loadMappingItems(mappingListId);
    const matchingItem = findMappingItem(items, value);
    if (matchingItem) {
      return {
        displayValue: matchingItem.displayValue || value,
        iconName: matchingItem.iconName,
        iconColor: matchingItem.iconColor,
        backgroundColor: matchingItem.backgroundColor,
        textColor: matchingItem.textColor
      };
    }

    return { displayValue: value };
  } catch (error) {
    console.error('Error applying mapping with styling:', error);
    return { displayValue: value };
  }
};

/**
 * Readable text colour for a given background. What prompted this: the tile carries its background colours
 * in its configuration (white and light grey by default), but the text colour came from the surrounding
 * style.
 */
export const readableTextColor = (backgroundColor?: string): string | undefined => textOnBackground(backgroundColor);
