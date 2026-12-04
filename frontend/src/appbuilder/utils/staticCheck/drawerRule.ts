import type { Finding } from './findingTypes';
import { asData, isObject, text, tileLabel, type Tile } from './layoutTiles';

const DRAWER_ACTIONS = new Set(['showDrawer', 'closeDrawer']);

/** Drawer ids a tile opens or closes; ids written as a binding ({{...}}) are decided at run time and skipped. */
const drawerReferences = (k: Tile): string[] => {
  const refs: string[] = [];
  const rowActions = asData(k.props.rowActions);
  if (Array.isArray(rowActions)) {
    for (const action of rowActions) {
      const id = isObject(action) ? text(action.drawerId) : undefined;
      if (id) refs.push(id);
    }
  }
  if (isObject(k.node.events)) {
    for (const handlers of Object.values(k.node.events)) {
      if (!Array.isArray(handlers)) continue;
      for (const handler of handlers) {
        if (!isObject(handler) || !DRAWER_ACTIONS.has(text(handler.actionType) ?? '')) continue;
        const id = isObject(handler.config) ? text(handler.config.drawerId) : undefined;
        if (id) refs.push(id);
      }
    }
  }
  if (k.kindName === 'formbuilder') {
    const schema = asData(k.props.schema);
    const id = isObject(schema) ? text(schema.closeDrawerOnSuccess) : undefined;
    if (id && id !== 'true') refs.push(id);
  }
  return refs.filter(id => !id.includes('{{'));
};

/**
 * A row action, event handler or form that targets a drawer which is not a drawer container of this page.
 * The click then only selects its row, with no error anywhere.
 */
export const ruleDrawerMissing = (layout: Record<string, unknown>, all: Tile[], findings: Finding[]): void => {
  const drawers = new Set<string>();
  if (Array.isArray(layout.containers)) {
    for (const c of layout.containers) {
      const id = isObject(c) && text(c.presentation) === 'drawer' ? text(c.id) : undefined;
      if (id) drawers.add(id);
    }
  }
  for (const k of all) {
    const reported = new Set<string>();
    for (const id of drawerReferences(k)) {
      if (drawers.has(id) || reported.has(id)) continue;
      reported.add(id);
      findings.push({
        rule: 'drawerMissing',
        severity: 'error',
        key: `noDrawer:${k.path}:${id}`,
        text: 'pageCheck.static.drawerMissing',
        values: { tile: tileLabel(k), drawer: id },
        componentId: k.id,
        componentType: k.kindName
      });
    }
  }
};
