import type { Finding } from './findingTypes';
import { text, tileLabel, type Tile } from './layoutTiles';

/**
 * Data tiles whose ONLY route to content is a query (named page query or own dataset + SQL).
 * Tiles that can show another tile's selected row or a fixed property value are deliberately absent; editor sample data does not count.
 */
const DATA_TILES = new Set([
  'chart', 'waterfall', 'parcoords', 'sparkline', 'boxplot', 'scatter',
  'wordcloud', 'heatmap', 'radar', 'chord', 'statetimeline', 'treemap',
  'geomap', 'histogram', 'graph', 'tree', 'roc', 'confusion', 'pivot',
  'sankey', 'timeline'
]);

/** A data tile without a query or without a data source. */
export const ruleTileWithoutQuery = (
  all: Tile[],
  namedQueries: Set<string>,
  findings: Finding[]
): void => {
  for (const k of all) {
    if (!DATA_TILES.has(k.kindName)) continue;
    // Route 1: a named page query brings its own data source.
    const namedQuery = text(k.props.queryName);
    if (namedQuery && namedQueries.has(namedQuery)) continue;

    const source = text(k.node.dataset) ?? text(k.props.dataset);
    const sql = text(k.props.query);
    if (source && sql) continue;

    findings.push({
      rule: 'tileWithoutQuery',
      severity: 'error',
      key: `noQuery:${k.path}`,
      text: !sql && !source
        ? 'pageCheck.static.tileWithoutQuery'
        : (!sql ? 'pageCheck.static.tileWithoutSql' : 'pageCheck.static.tileWithoutDataset'),
      values: { tile: tileLabel(k), type: k.kindName },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};

/**
 * Text tiles and the property holding their template.
 * An empty template renders nothing at all (HtmlComponent: `if (!template) return ... null`), which is provable without assumptions.
 */
const CONTENT_TILES: Record<string, string> = {
  html: 'html',
  delimitedtable: 'value'
};

/** A text tile whose template is empty. */
export const ruleTileWithoutContent = (all: Tile[], findings: Finding[]): void => {
  for (const k of all) {
    const field = CONTENT_TILES[k.kindName];
    if (!field) continue;
    // If the field is absent entirely, the tile follows the older shape where `content` is the content.
    if (k.props[field] === undefined) continue;
    if (text(k.props[field]) !== undefined) continue;
    // A tile that takes its content from a query is not empty.
    if (text(k.props.detailQuery) || text(k.props.query)) continue;

    findings.push({
      rule: 'tileWithoutContent',
      severity: 'error',
      key: `noContent:${k.path}`,
      text: 'pageCheck.static.tileWithoutContent',
      values: { tile: tileLabel(k), field },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};
