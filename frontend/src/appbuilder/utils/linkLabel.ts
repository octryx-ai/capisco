import {resolveI18n} from './textResolve';

/** Display names are independent of the immutable link fields, and without a display field the technical value never leaks.
 * Existing links without this option keep their label.
 */
export function rowLinkLabel(config: {labelField?: unknown; label?: unknown}, row: unknown,
  formattedCell: string, t: Parameters<typeof resolveI18n>[1]): string {
  const field = typeof config.labelField === 'string' ? config.labelField.trim() : '';
  if (field) {
    const value = row && typeof row === 'object' && Object.prototype.hasOwnProperty.call(row, field)
      ? (row as Record<string, unknown>)[field] : undefined;
    if (typeof value === 'string' && value.trim()) return value;
    if (typeof value === 'number' && Number.isFinite(value)
      && (!Number.isInteger(value) || Number.isSafeInteger(value))) return String(value);
    return config.label ? resolveI18n(String(config.label), t) : '—';
  }
  return config.label ? resolveI18n(String(config.label), t) : formattedCell;
}
