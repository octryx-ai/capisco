import i18next from 'i18next';
import * as referenceResolver from './referenceResolver';
import { getAppBuilderStore } from '../store/storeRegistry';
import { tenantDisplay } from './tenants';
import { escapeHtml } from './safeHtml';
import { pageParamTypes } from './pageParamTypes';
import type { TFunc } from '../../utils/translateFunction';

const asText = (text: string) => text;
const sqlText = (text: string) => text.replace(/'/g, "''");

/**
 * Shared text resolution for App Builder components:
 * - i18n:   texts prefixed with "t:" are resolved via i18next (database-backed
 *           translations)
 * - ${var}: placeholders are substituted from row data (the selected row) and
 *           page parameters
 */

/**
 * Resolves "t:<key>" via the given i18next t function and returns other texts unchanged.
 * A whole-content binding ({{ row.count }}) yields its raw value: numbers and booleans as text, anything else nothing.
 */
export const resolveI18n = (input: unknown, t?: TFunc, fallback?: string, values?: Record<string, unknown>): string => {
  if (input === null || input === undefined || input === '') return '';
  if (typeof input === 'number' || typeof input === 'boolean' || typeof input === 'bigint') return String(input);
  if (typeof input !== 'string') return '';
  const text = input;
  if (t && text.startsWith('t:')) {
    const key = text.slice(2).trim();
    // Database bundles are FLAT ("a.b" as a literal key), i18next's default is
    // nested: first a flat lookup (keySeparator off), then the normal lookup,
    // then the key as a fallback. values fill the text's {{name}} placeholders.
    const flat = t(key, { ...values, keySeparator: false, defaultValue: '' });
    if (flat) return flat;
    return t(key, { ...values, defaultValue: fallback ?? key });
  }
  return text;
};

/**
 * Page parameters of the viewer route (from the URL query).
 * Set by the AppBuilderViewer in window.appBuilderPageParams.
 */
export const getPageParams = (): Record<string, string> => {
  const base = (window as any).appBuilderPageParams || {};
  const simulated = (window as any).__capiscoSimulatedParams;
  return simulated && typeof simulated === 'object' ? { ...base, ...simulated } : base;
};

/**
 * Matches a placeholder ${name}.
 * Only use with .replace() and .match(); .test() on this /g regex would depend on lastIndex.
 */
const PLACEHOLDER = /\$\{([^}]+)\}/g;

/**
 * ${user.language}: the language the viewer has chosen (two letters, e.g. "de"
 * or "en"). Queries use it to return their readable texts in that language;
 * the page re-runs such queries when the language changes.
 */
/**
 * ${t:key}: the text of a translation key in the viewer's language. Queries use
 * it for their readable texts ('${t:query.orders.status.shipped}'), so a
 * new language needs no change to the SQL - only its translations.
 */
const translationText = (name: string): string => {
  const key = name.slice('t:'.length).trim();
  return String(i18next.t(key, { defaultValue: key, interpolation: { escapeValue: false } }));
};

export const currentLanguage = (): string => {
  const lang = String(i18next.language || 'en').slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(lang) ? lang : 'en';
};

/**
 * The value of ONE placeholder for display. Unresolvable means an empty
 * string - a function of its own so that substituteVars and the title
 * resolution below get the same answer ("does this placeholder have a
 * value?").
 */
const placeholderValue = (
  rawName: string,
  data: Record<string, any> | null | undefined,
  pageParams: Record<string, string>
): string => {
  const name = String(rawName).trim();
  if (name.startsWith('param.')) {
    const p = pageParams[name.slice('param.'.length)];
    return p !== undefined && p !== null ? String(p) : '';
  }
  if (name === 'user.language') return currentLanguage();
  if (name.startsWith('t:')) return translationText(name);
  if (name.startsWith('input.')) {
    const inputs = (window as any).appBuilderActionInputs || {};
    const iv = inputs[name.slice('input.'.length)];
    return iv !== undefined && iv !== null ? String(iv) : '';
  }
  if (name.startsWith('filter.')) {
    const filters = (window as any).appBuilderPageFilters || {};
    const fv = filters[name.slice('filter.'.length)];
    return fv !== undefined && fv !== null ? String(fv) : '';
  }
  // Details of the logged-in user, e.g. ${user.tenant.name}, as used by tile titles.
  if (name.startsWith('user.')) {
    return userDetail(name.slice('user.'.length));
  }
  // ${tenant.field}: shows the tenant name (with the id in brackets) for a tenant id field.
  // Display only; substituteVarsSql does not know this form.
  if (name.startsWith('tenant.')) {
    const field = name.slice('tenant.'.length);
    const raw = data ? (data as any)[field] : undefined;
    return tenantDisplay(raw);
  }
  const v = data ? (data as any)[name] : undefined;
  return v !== undefined && v !== null ? String(v) : '';
};

/**
 * Substitutes ${param.x} (page parameter) and ${x} (field of the passed data), with unresolvable ones becoming empty.
 * For titles use substituteVarsInTitle, which also drops the label of an empty value.
 */
export const substituteVars = (
  template: string | undefined | null,
  data?: Record<string, any> | null,
  params?: Record<string, string>,
  encode?: (value: string) => string
): string => {
  if (!template) return '';
  const pageParams = params || getPageParams();
  return template.replace(PLACEHOLDER, (_m, rawName) => {
    const name = String(rawName).trim();
    // ${html:field} is the deliberate opt-out of escaping; the result is still cleaned by sanitizeHtml.
    if (encode && name.startsWith('html:')) return placeholderValue(name.slice(5), data, pageParams);
    const value = placeholderValue(name, data, pageParams);
    return encode ? encode(value) : value;
  });
};

/**
 * Separator between tile title additions: a whitespace-surrounded dash or , ; |, never a colon (that belongs to a label).
 * The capture group makes String.split keep the separators for reassembly.
 */
const TITLE_SEPARATOR = /(\s*[,;|]\s*|\s+[-–—]\s+)/;

/**
 * Does the fragment contain placeholders, and is NONE of them filled?
 * Exactly then it carries no information and may disappear.
 */
const onlyEmptyPlaceholders = (
  fragment: string,
  data: Record<string, any> | null | undefined,
  pageParams: Record<string, string>
): boolean => {
  const matches = fragment.match(PLACEHOLDER);
  if (!matches) return false;
  return matches.every(p => placeholderValue(p.slice(2, -1), data, pageParams) === '');
};

/** Clears dangling separators at the start and end and collapses whitespace. */
const tidySeparators = (text: string): string =>
  text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:|\-–—]+/, '')
    .replace(/[\s,;:|\-–—]+$/, '')
    .trim();

/**
 * Substitutes placeholders into a display title, dropping each addition without a value along with its label,
 * separator or brackets. If the title has only additions, the first is kept.
 */
export const substituteVarsInTitle = (
  template: string | undefined | null,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => {
  if (!template) return '';
  const pageParams = params || getPageParams();
  if (!template.includes('${')) return template.trim();

  // 1. Drop empty bracketed additions together with the space before them.
  const withoutBrackets = template.replace(/\s*\(([^()]*)\)/g, (matches, inner: string) =>
    onlyEmptyPlaceholders(inner, data, pageParams) ? '' : matches);

  // 2. Split into name + additions; split keeps the separators at the odd
  //    positions, so the separator BEFORE part i is in parts[i-1].
  const parts = withoutBrackets.split(TITLE_SEPARATOR);
  let assembled = '';
  let taken = 0;
  // Of a dropped chain the EARLIEST separator remains: if "Interval: ${x}"
  // falls away, " - " still leads on to the next addition rather than that
  // addition's comma ("Histogram, Timestamp: ..." would read wrong).
  let pendingSeparator = '';
  for (let i = 0; i < parts.length; i += 2) {
    if (!pendingSeparator) pendingSeparator = i > 0 ? parts[i - 1] : '';
    if (onlyEmptyPlaceholders(parts[i], data, pageParams)) continue;
    // The first part taken over starts the title and gets no separator.
    assembled += (taken === 0 ? '' : pendingSeparator) + parts[i];
    pendingSeparator = '';
    taken++;
  }
  if (taken === 0) assembled = parts[0] ?? '';

  return tidySeparators(substituteVars(assembled, data, pageParams));
};

/**
 * Like substituteVars, but for SQL contexts: single quotes are escaped so that
 * substituted values cannot break a query (no replacement for real bind
 * parameters; sufficient for read-only detail queries).
 */
export const substituteVarsSql = (
  template: string | undefined | null,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => {
  if (!template) return '';
  const pageParams = params || getPageParams();
  return template.replace(/\$\{([^}]+)\}/g, (match, rawName, offset: number) => {
    const { value: v, present: fieldPresent } = sqlPlaceholderValue(String(rawName).trim(), data, pageParams);

    // If the placeholder is already quoted in the template, insert only the value.
    const quotedInTemplate = template[offset - 1] === "'" && template[offset + match.length] === "'";

    if (v === undefined || v === null) {
      // The column is present but empty: insert it as SQL NULL. An empty
      // string would produce "COLUMN = " and make the whole tile fail on a
      // syntax error.
      if (fieldPresent && v === null && !quotedInTemplate) return 'NULL';
      return '';
    }

    const escaped = String(v).replace(/'/g, "''");
    if (quotedInTemplate) return escaped;

    // Otherwise produce a valid SQL literal: numbers bare, everything else
    // quoted. Without this every UUID and every text fails with "trailing junk
    // after numeric literal"; with blind quoting every number on a numeric or
    // time column fails instead.
    // A page parameter declared as text stays text, even when it holds digits only (page setting paramTypes).
    const name = String(rawName).trim();
    const declaredText = name.startsWith('param.') && pageParamTypes()[name.slice('param.'.length)] === 'text';
    const isNumeric = !declaredText && (typeof v === 'number' || (/^-?\d+(\.\d+)?$/.test(String(v).trim()) && String(v).trim() !== ''));
    return isNumeric ? escaped : `'${escaped}'`;
  });
};

/**
 * The value of one ${name} of an SQL template - shared by substituteVarsSql and
 * by the registered statements (utils/registeredQuery), which send the values
 * instead of the filled SQL. present: the row carries the field (a NULL there is
 * a value, a missing field a gap).
 */
export const sqlPlaceholderValue = (
  name: string,
  data?: Record<string, any> | null,
  pageParams: Record<string, string> = getPageParams()
): { value: any; present: boolean } => {
    let v: any;
    let fieldPresent = false;
    if (name.startsWith('param.')) {
      v = pageParams[name.slice('param.'.length)];
    } else if (name.startsWith('input.')) {
      const inputs = (window as any).appBuilderActionInputs || {};
      v = inputs[name.slice('input.'.length)];
    } else if (name.startsWith('filter.')) {
      const filters = (window as any).appBuilderPageFilters || {};
      v = filters[name.slice('filter.'.length)];
    } else if (name.startsWith('report.')) {
      // Report parameters: report.<name>, report.<name>.from / .to - set by the
      // report screens from /parameters/resolve; in the PDF render the server overwrites them from the ticket.
      v = ((window as any).appBuilderReportValues || {})[name];
    } else if (name === 'user.language') {
      v = currentLanguage();
    } else if (name.startsWith('user.')) {
      // ${user.username}, ${user.tenant.id}, ...: always the signed-in user, never a row field (deriveTriggers relies on it).
      // Convenience filter only; backend dataset ACL/RLS remains authoritative.
      v = userDetail(name.slice('user.'.length));
    } else if (name.startsWith('t:')) {
      v = translationText(name);
    } else {
      fieldPresent = !!data && Object.prototype.hasOwnProperty.call(data, name);
      v = fieldPresent ? (data as any)[name] : undefined;
    }
    return { value: v, present: fieldPresent };
};

/**
 * Checks whether a template contains placeholders without a value (yet).
 * Detail widgets must not send such queries, which would otherwise become invalid SQL.
 */
export const hasUnresolvedVars = (
  template: string | undefined | null,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): boolean => {
  if (!template) return false;
  const pageParams = params || getPageParams();
  const matches = template.match(/\$\{([^}]+)\}/g);
  if (!matches) return false;
  return matches.some(match => {
    const name = match.slice(2, -1).trim();
    // Filter and input values are optional on purpose (an empty filter is no
    // filter). Such placeholders have to be quoted in the query, e.g.
    // NULLIF('${filter.x}','') IS NULL OR COLUMN = '${filter.x}'.
    if (name.startsWith('filter.') || name.startsWith('input.')) return false;
    if (name === 'user.language' || name.startsWith('t:')) return false;
    if (name.startsWith('user.')) return userDetail(name.slice('user.'.length)) === '';
    // Report parameters: resolved once the server answered (an empty tenant = all visible is a value too).
    if (name.startsWith('report.')) {
      const values = (window as any).appBuilderReportValues;
      return !values || !Object.prototype.hasOwnProperty.call(values, name) || values[name] === undefined || values[name] === null;
    }
    if (name.startsWith('param.')) {
      const value = pageParams[name.slice('param.'.length)];
      if (value !== undefined && value !== null && value !== '') return false;
      // Missing page parameter: a quoted placeholder ('${param.x}') is optional
      // context - the empty string still yields valid SQL, e.g.
      // '${param.x}' = '' OR COLUMN = '${param.x}'. Unquoted ones stay required.
      return !template.includes(`'${match}'`);
    }
    // A field the row carries as NULL is a value, not a missing entry, so the widget may query.
    // substituteVarsSql inserts SQL NULL for it, keeping the SQL valid.
    if (data && Object.prototype.hasOwnProperty.call(data, name)) {
      const value = (data as any)[name];
      return value === undefined || value === '';
    }
    return true;
  });
};

/**
 * True when the template references ${param.x} placeholders and every one of them has a page parameter value.
 * Grids with autoLoad=false then load anyway, since the handed-over context IS the search.
 */
export const hasSatisfiedPageParams = (
  template: string | undefined | null,
  params?: Record<string, string>
): boolean => {
  if (!template) return false;
  const pageParams = params || getPageParams();
  const matches = template.match(/\$\{param\.([^}]+)\}/g);
  if (!matches || matches.length === 0) return false;
  return matches.every(match => {
    const key = match.slice('${param.'.length, -1).trim();
    const value = pageParams[key];
    return value !== undefined && value !== null && value !== '';
  });
};

/** One detail of the signed-in user, dotted path (e.g. "tenant.name"). */
const userDetail = (path: string): string => {
  try {
    const raw = localStorage.getItem('user_data');
    if (!raw) return '';
    let value: any = JSON.parse(raw);
    for (const part of path.split('.')) {
      if (value == null) return '';
      value = value[part];
    }
    return value !== undefined && value !== null ? String(value) : '';
  } catch (_e) {
    return '';
  }
};

// Moved to their own module; re-exported because many widgets import them from here.
export { getCurrentUserRoles, getCurrentUserGroups, isVisibleForGroups, isVisibleForRoles } from './userVisibility';

/**
 * Resolves {{...}} references (variables, components, queries, globals) using the store from the registry.
 * Importing the store directly would create a cycle; without a created store the text stays as is.
 */
const resolveDoubleBraces = (template: unknown, encode: (text: string) => string): string => {
  // Do not trust this to be a string: the settings come from JSON, where
  // "max" or "value" is often a number. Calling .includes() on one of those
  // crashed the widget - and with it the whole page.
  if (typeof template !== 'string') {
    return template === undefined || template === null ? '' : String(template);
  }
  if (!template.includes('{{')) return template;
  const store = getAppBuilderStore();
  if (!store) return template;
  let resolver: any;
  let snapshot: any;
  try {
    resolver = referenceResolver;
    snapshot = store.getState().getAllState();
  } catch (e) {
    return template;
  }

  return template.replace(/\{\{([^}]+)\}\}/g, (_m, rawPath) => {
    let value: any;
    try {
      value = resolver.resolveReference(String(rawPath).trim(), snapshot);
    } catch {
      value = undefined;
    }
    if (value === undefined || value === null) return '';
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return encode(text);
  });
};

/** The value of one {{expression}} as text ('' when it has none) - for the registered statements. */
export const braceValue = (expression: string): string => resolveDoubleBraces('{{' + expression + '}}', asText);

/**
 * One resolution for both syntaxes: first {{...}} (variables, query results,
 * component states), then ${...} (row fields, page parameters, filters,
 * inputs). Existing layouts use ${...} and stay valid unchanged.
 */
export const resolveAll = (
  template: unknown,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => substituteVars(resolveDoubleBraces(template ?? '', asText), data, params);

/** Like resolveAll, but SQL-safe (single quotes are doubled). */
export const resolveAllSql = (
  template: unknown,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => substituteVarsSql(resolveDoubleBraces(template ?? '', sqlText), data, params);

/**
 * Like resolveAll, but for HTML templates: every value that comes from data, parameters or state is HTML-escaped,
 * so a row field or URL parameter can never add markup. Clean the result with sanitizeHtml before display.
 */
export const resolveAllHtml = (
  template: unknown,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => substituteVars(resolveDoubleBraces(template ?? '', escapeHtml), data, params, escapeHtml);

/** substituteVars for HTML templates: ${...} values are HTML-escaped (opt-out: ${html:field}). */
export const substituteVarsHtml = (
  template: string | undefined | null,
  data?: Record<string, any> | null,
  params?: Record<string, string>
): string => substituteVars(template, data, params, escapeHtml);
