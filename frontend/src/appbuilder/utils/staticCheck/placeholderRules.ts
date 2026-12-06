import type { FoundQuery } from '../pageCheck';
import { withoutCommentsAndLiterals } from '../sqlColumns';
import type { Finding } from './findingTypes';
import { asData, isObject, text, type Tile } from './layoutTiles';

/** `${...}` in both of its bracket forms. */
const BRACED = /\$\{([^}]+)\}/g;

/**
 * The dollar form without braces. Only `dynamictabs` substitutes such a thing (just `$tabParam`); elsewhere it reaches the database unchanged.
 */
const SINGLE_DOLLAR = /\$([A-Za-z_][A-Za-z0-9_]*)(?![A-Za-z0-9_$])/g;

/** The only name the tabs tile substitutes. */
const TAB_PLACEHOLDER = 'tabParam';

/** Tiles that provide an input value under `${input.<name>}` (they write `window.appBuilderActionInputs`). */
const INPUT_TILES = new Set([
  'input', 'textarea', 'select', 'multiselect', 'checkbox', 'switch', 'slider',
  'datepicker', 'radiogroup', 'rating', 'filepicker'
]);

/**
 * The template a fresh grid or tabs tile comes with: `SELECT * FROM table ...`.
 * `table` is a reserved word and cannot be a real unquoted table name, so a match means the template was never filled in.
 */
const TEMPLATE = /\bfrom\s+table\b/i;

/** The names inside every `${...}` of a text. */
export const placeholderNames = (sql: string): string[] => {
  const names: string[] = [];
  let match: RegExpExecArray | null;
  BRACED.lastIndex = 0;
  while ((match = BRACED.exec(sql)) !== null) names.push(match[1].trim());
  return names;
};

/**
 * Placeholders that nobody on this page can fill: `${filter.x}` needs a filter of that name, `${input.x}` an input tile.
 * `${param.x}` comes from the address and cannot be checked statically, so it is left alone.
 */
export const rulePlaceholders = (
  queries: FoundQuery[],
  all: Tile[],
  findings: Finding[],
  headerNames: string[] = [],
  crossFilterOn = false
): void => {
  // the page's own "time range & filters" (settings.pageFilters) fills ${filter.x} as a filter bar does
  const filterNames = new Set<string>(headerNames.map(n => n.toLowerCase()));
  const inputNames = new Set<string>();
  for (const k of all) {
    if (k.kindName === 'filterbar') {
      const list = asData(k.props.filters);
      if (Array.isArray(list)) {
        for (const f of list) {
          const n = isObject(f) ? text(f.name) : undefined;
          if (n) filterNames.add(n.toLowerCase());
        }
      }
    }
    if (INPUT_TILES.has(k.kindName)) {
      inputNames.add(k.id.toLowerCase());
      const state = text(k.props.stateName);
      if (state) inputNames.add(state.toLowerCase());
    }
  }

  for (const query of queries) {
    const missingNames: string[] = [];
    for (const raw of placeholderNames(query.rawSql)) {
      const small = raw.toLowerCase();
      // With cross-filtering on, ${filter.cf.x} is the page's cross-filter (empty until a chart is clicked)
      if (crossFilterOn && small.startsWith('filter.cf.')) continue;
      if (small.startsWith('filter.') && !filterNames.has(small.slice(7))) missingNames.push(raw);
      else if (small.startsWith('input.') && !inputNames.has(small.slice(6))) missingNames.push(raw);
    }

    // Look for the brace-less form only after removing the braced one, or `$filter` inside `${filter.x}` would match.
    const withoutBraces = query.rawSql.replace(BRACED, ' ');
    // A dollar inside a text literal (e.g. '$5.00') is not a placeholder.
    const statementOnly = withoutCommentsAndLiterals(withoutBraces);
    let match: RegExpExecArray | null;
    SINGLE_DOLLAR.lastIndex = 0;
    while ((match = SINGLE_DOLLAR.exec(statementOnly)) !== null) {
      const isTabPlaceholder = query.componentType === 'dynamictabs' && match[1] === TAB_PLACEHOLDER;
      if (!isTabPlaceholder) missingNames.push('$' + match[1]);
    }

    if (missingNames.length > 0) {
      findings.push({
        rule: 'placeholderWithoutSource',
        severity: 'error',
        key: `placeholder:${query.key}`,
        text: 'pageCheck.static.placeholderWithoutSource',
        values: {
          tile: query.label,
          placeholder: [...new Set(missingNames)].join(', ')
        },
        componentId: query.componentId,
        componentType: query.componentType
      });
    }
  }
};

/** A query that is still the creation template. */
export const ruleTemplate = (queries: FoundQuery[], findings: Finding[]): void => {
  for (const query of queries) {
    if (!TEMPLATE.test(withoutCommentsAndLiterals(query.rawSql))) continue;
    findings.push({
      rule: 'templateNotFilledIn',
      severity: 'error',
      key: `template:${query.key}`,
      text: 'pageCheck.static.templateNotFilledIn',
      values: { tile: query.label },
      componentId: query.componentId,
      componentType: query.componentType
    });
  }
};
