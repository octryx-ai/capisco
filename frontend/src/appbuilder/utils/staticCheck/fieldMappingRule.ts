import { columnsOf } from '../sqlColumns';
import type { Finding } from './findingTypes';
import { FIELD_NEEDS, fieldNames } from './fieldNeeds';
import { queryOf, tileLabel, type Tile } from './layoutTiles';

/**
 * Finds the tile whose fields point at nothing: no construction is complete, or a used field is not in the select list.
 * The second statement is only made when the select list could be read IN FULL; with `SELECT *` the rule stays silent.
 */
export const ruleFieldMapping = (
  all: Tile[],
  namedQueries: Map<string, string>,
  findings: Finding[]
): void => {
  for (const k of all) {
    const need = FIELD_NEEDS[k.kindName];
    if (!need) continue;
    if (need.dropped?.(k.props)) continue;

    const sql = queryOf(k, namedQueries);
    if (!sql) continue;

    // The meant construction is the complete one, else the one that got furthest (or `roc` always fires on the other).
    const missingPerGroup = need.groups.map(g =>
      g.filter(n => fieldNames(need, k.props, n).length === 0));
    const satisfiedIndex = missingPerGroup.findIndex(f => f.length === 0);

    if (satisfiedIndex < 0) {
      const best = missingPerGroup.reduce((a, b) => (b.length < a.length ? b : a));
      findings.push({
        rule: 'fieldMappingMissing',
        severity: 'error',
        key: `fieldMissing:${k.path}`,
        text: 'pageCheck.static.fieldNotSet',
        values: { tile: tileLabel(k), type: k.kindName, fields: best.join(', ') },
        componentId: k.id,
        componentType: k.kindName
      });
      continue;
    }

    const group = need.groups[satisfiedIndex];

    // Source = target: every row is a self-reference and gets skipped.
    if (need.notEqual) {
      const [a, b] = need.notEqual;
      const links = fieldNames(need, k.props, a)[0];
      const rightField = fieldNames(need, k.props, b)[0];
      if (links && links === rightField) {
        findings.push({
          rule: 'fieldMappingMissing',
          severity: 'error',
          key: `fieldSame:${k.path}`,
          text: 'pageCheck.static.fieldSourceEqualsTarget',
          values: { tile: tileLabel(k), field: links, source: a, target: b },
          componentId: k.id,
          componentType: k.kindName
        });
      }
    }

    const columnShape = columnsOf(sql);
    if (!columnShape.complete) continue;
    const missingItems = new Set<string>();
    for (const property of group) {
      for (const field of fieldNames(need, k.props, property)) {
        if (columnShape.columns.has(field.toLowerCase())) continue;
        missingItems.add(field);
      }
    }
    if (missingItems.size === 0) continue;

    findings.push({
      rule: 'fieldMappingMissing',
      severity: 'error',
      key: `fieldUnknown:${k.path}`,
      text: 'pageCheck.static.fieldNotInQuery',
      values: { tile: tileLabel(k), type: k.kindName, fields: [...missingItems].join(', ') },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};
