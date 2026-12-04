import type { Finding } from './findingTypes';
import { asData, isObject, text, tileLabel, type Tile } from './layoutTiles';
import { placeholderNames } from './placeholderRules';

/** Tiles that set `window.capiscoSelectedRow` on a row selection. */
const SELECTION_SENDERS = new Set(['aggrid', 'tree', 'graph', 'list', 'dynamictabs']);

/** The name a tile listens for when it names none of its own. */
const SELECTION_DEFAULT = 'capiscoSelectedRow';

/**
 * The properties whose placeholders the runtime fills from the selected ROW (besides the tile title).
 * Deliberately narrow: the content table uses `${...}` in its format templates for something else entirely.
 */
const FROM_ROW: string[] = ['html', 'entityValue'];

/** Prefixes that do NOT come from the row selection. */
const NOT_FROM_ROW = ['param.', 'user.', 'filter.', 'input.'];

/** Does at least one of these placeholders require a field from the row? */
const fromRow = (names: string[]): boolean =>
  names.some(n => {
    const small = n.trim().toLowerCase();
    return !NOT_FROM_ROW.some(p => small.startsWith(p));
  });

/**
 * Does this tile need a selected row at all? A tile with its own query fetches its row itself (useDetailRow), so only that query's placeholders decide.
 */
const needsRow = (k: Tile): boolean => {
  const ownSource = text(k.props.dataset) ?? text(k.node.dataset);
  const ownQuery = text(k.props.detailQuery) ?? text(k.props.query);
  if (ownSource && ownQuery) return fromRow(placeholderNames(ownQuery));

  const names: string[] = [...placeholderNames(text(k.node.content) ?? '')];
  for (const field of FROM_ROW) {
    const value = text(k.props[field]);
    if (value) names.push(...placeholderNames(value));
  }
  return fromRow(names);
};

/**
 * A tile listening for a row selection that nobody on this page sends - it stays empty without any error.
 * Custom names are accepted when a form (`exposeAsVariable`) or a `setVariable` action sets them.
 */
export const ruleEventWithoutSender = (all: Tile[], findings: Finding[]): void => {
  const hasSelectionSender = all.some(k => SELECTION_SENDERS.has(k.kindName));

  /** Names set on this page other than by the row selection. */
  const ownNames = new Set<string>();
  for (const k of all) {
    const schema = asData(k.props.schema);
    const asVariable = isObject(schema) ? text(schema.exposeAsVariable) : undefined;
    if (asVariable) ownNames.add(asVariable);
    const eventList = isObject(k.node.events) ? k.node.events : null;
    if (eventList) {
      for (const list of Object.values(eventList)) {
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
          if (!isObject(entry)) continue;
          const columnConfig = isObject(entry.config) ? entry.config : null;
          const variable = columnConfig ? text(columnConfig.variableName) : undefined;
          if (variable) ownNames.add(variable);
        }
      }
    }
  }

  for (const k of all) {
    // A tile that sends data itself does not listen to itself.
    if (SELECTION_SENDERS.has(k.kindName)) continue;
    if (!needsRow(k)) continue;

    const source = text(k.props.listenTo) ?? SELECTION_DEFAULT;
    if (source === SELECTION_DEFAULT ? hasSelectionSender : ownNames.has(source)) continue;

    findings.push({
      rule: 'eventWithoutSender',
      severity: 'hint',
      key: `noSender:${k.path}`,
      text: 'pageCheck.static.eventWithoutSender',
      values: { tile: tileLabel(k), event: source },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};
