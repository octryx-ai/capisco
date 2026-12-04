export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A trimmed non-empty string (numbers as text), else undefined. */
export const text = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const t = value.trim();
    return t.length > 0 ? t : undefined;
  }
  if (typeof value === 'number') return String(value);
  return undefined;
};

/**
 * Reads a field that appears in the layout sometimes as an object and sometimes as JSON text.
 * The editor writes `linkColumns` and `rows` as text, older imports as an object - both must be checked.
 */
export const asData = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const t = value.trim();
  if (!t.startsWith('{') && !t.startsWith('[')) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

export interface Tile {
  node: Record<string, unknown>;
  props: Record<string, unknown>;
  id: string;
  kindName: string;
  path: string;
}

/** All tiles of a layout, nested to any depth. */
export const tiles = (layout: unknown): Tile[] => {
  const found: Tile[] = [];
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((k, i) => walk(k, `${path}[${i}]`));
      return;
    }
    if (!isObject(node)) return;
    const kindName = text(node.type);
    if (kindName && isObject(node.properties)) {
      found.push({
        node,
        props: node.properties,
        id: text(node.id) ?? path,
        kindName,
        path
      });
    }
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === 'object' && value !== null) walk(value, `${path}.${key}`);
    }
  };
  walk(isObject(layout) ? layout.containers : null, 'containers');
  return found;
};

/** What stands in front of the message in the report. */
export const tileLabel = (tile: Tile): string =>
  text(tile.node.content) ?? tile.id;

/**
 * A tile's query - its own SQL or a named page query.
 * Without either the select-list rules stay silent, since the tile-without-query rule has already reported it.
 */
export const queryOf = (k: Tile, namedQueries: Map<string, string>): string | undefined => {
  const namedQuery = text(k.props.queryName);
  if (namedQuery) {
    const sql = namedQueries.get(namedQuery);
    if (sql) return sql;
  }
  const source = text(k.node.dataset) ?? text(k.props.dataset);
  const ownQueryKind = text(k.props.query);
  return source && ownQueryKind ? ownQueryKind : undefined;
};
