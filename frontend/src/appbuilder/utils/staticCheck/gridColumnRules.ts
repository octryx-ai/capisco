import { columnsOf } from '../sqlColumns';
import type { Finding } from './findingTypes';
import { asData, isObject, queryOf, text, tileLabel, type Tile } from './layoutTiles';

/**
 * A visible grid column that can never receive a value: the grid takes its columns from `columnConfigs`, not from the result.
 * Hidden columns are skipped, and the rule only speaks when the select list could be read IN FULL.
 */
export const ruleColumnsWithoutData = (
  all: Tile[],
  namedQueries: Map<string, string>,
  findings: Finding[]
): void => {
  for (const k of all) {
    const columnConfigMap = asData(k.props.columnConfigs);
    if (!isObject(columnConfigMap)) continue;
    const sql = queryOf(k, namedQueries);
    if (!sql) continue;
    const columnShape = columnsOf(sql);
    if (!columnShape.complete) continue;

    const missingItems: string[] = [];
    let visible = 0;
    for (const [column, columnConfig] of Object.entries(columnConfigMap)) {
      if (!isObject(columnConfig)) continue;
      if (columnConfig.hidden === true || columnConfig.hidden === 'true') continue;
      visible++;
      const field = text(columnConfig.field) ?? column;
      if (!columnShape.columns.has(field.toLowerCase())) missingItems.push(field);
    }
    if (missingItems.length === 0) continue;

    findings.push({
      rule: 'columnWithoutData',
      severity: 'error',
      key: `columnWithoutData:${k.path}`,
      text: 'pageCheck.static.columnWithoutData',
      values: {
        tile: tileLabel(k),
        count: missingItems.length,
        visible,
        returned: columnShape.columns.size,
        columns: missingItems.slice(0, 8).join(', ')
      },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};

/** Short upper-case names below this length ("ID", "SKU", "URL") are meant that way. */
const TECHNICAL_FROM = 4;

/**
 * Does the header look like a database column name? Equal to the field AND all upper/lower case or containing an underscore.
 */
const looksTechnical = (title: string, field: string): boolean => {
  const t = title.trim();
  if (t === '') return false;
  if (t.replace(/[\s_]/g, '').toLowerCase() !== field.replace(/[\s_]/g, '').toLowerCase()) return false;
  if (t.includes('_')) return true;
  if (t.includes(' ')) return false;
  const upperCased = t === t.toUpperCase() && /[A-Z]/.test(t);
  const lowerCased = t === t.toLowerCase() && /[a-z]/.test(t);
  return (upperCased || lowerCased) && t.length >= TECHNICAL_FROM;
};

/** Visible grid columns whose header is the raw database column name. */
export const ruleRawHeadings = (all: Tile[], findings: Finding[]): void => {
  for (const k of all) {
    const columnConfigMap = asData(k.props.columnConfigs);
    if (!isObject(columnConfigMap)) continue;
    const raw: string[] = [];
    for (const [column, columnConfig] of Object.entries(columnConfigMap)) {
      if (!isObject(columnConfig)) continue;
      // Nobody sees hidden columns, so their header does not matter.
      if (columnConfig.hidden === true || columnConfig.hidden === 'true') continue;
      const field = text(columnConfig.field) ?? column;
      const title = text(columnConfig.title);
      // Without a title the grid shows the column name itself (useTableColumns: `config.title || column`).
      if (!title) {
        if (looksTechnical(field, field)) raw.push(field);
        continue;
      }
      // A t: key gets translated and is never raw.
      if (title.startsWith('t:')) continue;
      if (looksTechnical(title, field)) raw.push(title);
    }
    if (raw.length === 0) continue;
    findings.push({
      rule: 'rawHeading',
      severity: 'hint',
      key: `rawHeading:${k.path}`,
      text: 'pageCheck.static.rawHeader',
      values: { tile: tileLabel(k), count: raw.length, columns: raw.slice(0, 8).join(', ') },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};
