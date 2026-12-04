import { columnsOfAll } from '../sqlColumns';
import type { Environment, Finding, PageInfo } from './findingTypes';
import { asData, isObject, text, tileLabel, type Tile } from './layoutTiles';

interface Link {
  pageId: number;
  /** Which values of the row the target page receives: target -> field. */
  params: Record<string, string>;
  /** Where the link hangs (column or row label). */
  wo: string;
}

/** All links of a tile to other pages. */
const linksOf = (k: Tile): Link[] => {
  const outgoing: Link[] = [];

  const fields = (raw: unknown): Record<string, string> => {
    const map: Record<string, string> = {};
    if (isObject(raw)) {
      for (const [target, field] of Object.entries(raw)) {
        const f = text(field);
        if (f) map[target] = f;
      }
    }
    return map;
  };

  // Grid tile: {"<column>": {"pageId": <id>, "params": {...}}}
  const linkColumns = asData(k.props.linkColumns);
  if (isObject(linkColumns)) {
    for (const [column, columnConfig] of Object.entries(linkColumns)) {
      if (!isObject(columnConfig)) continue;
      const target = Number(columnConfig.pageId);
      if (!Number.isFinite(target) || target <= 0) continue;
      outgoing.push({ pageId: target, params: fields(columnConfig.params), wo: column });
    }
  }

  // Content table: rows[].concatenation.link
  const rows = asData(k.props.rows);
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!isObject(row)) continue;
      const concatenated = isObject(row.concatenation) ? row.concatenation : null;
      const link = concatenated && isObject(concatenated.link) ? concatenated.link : null;
      if (!link || link.enabled === false) continue;
      const target = Number(link.pageId);
      if (!Number.isFinite(target) || target <= 0) continue;
      outgoing.push({
        pageId: target,
        params: fields(link.params),
        wo: text(row.label) ?? text(row.id) ?? '?'
      });
    }
  }

  // Breadcrumb: items[].pageId
  const items = asData(k.props.items);
  if (Array.isArray(items)) {
    for (const entry of items) {
      if (!isObject(entry)) continue;
      const target = Number(entry.pageId);
      if (!Number.isFinite(target) || target <= 0) continue;
      outgoing.push({ pageId: target, params: {}, wo: text(entry.label) ?? String(target) });
    }
  }

  return outgoing;
};

/** Links to pages that do not exist (error) or were never published (hint); silent without a page list. */
export const ruleLinkTargets = (all: Tile[], environment: Environment, findings: Finding[]): void => {
  if (!environment.pages || environment.pages.length === 0) return;
  const byId = new Map<number, PageInfo>();
  for (const s of environment.pages) byId.set(Number(s.id), s);

  for (const k of all) {
    for (const link of linksOf(k)) {
      const target = byId.get(link.pageId);
      if (!target) {
        findings.push({
          rule: 'targetPageMissing',
          severity: 'error',
          key: `targetMissing:${k.path}:${link.wo}:${link.pageId}`,
          text: 'pageCheck.static.targetPageMissing',
          values: { tile: tileLabel(k), where: link.wo, target: link.pageId },
          componentId: k.id,
          componentType: k.kindName
        });
        continue;
      }
      if (target.published === false) {
        findings.push({
          rule: 'targetPageNotPublished',
          severity: 'hint',
          key: `targetDraft:${k.path}:${link.wo}:${link.pageId}`,
          text: 'pageCheck.static.targetPageNotPublished',
          values: { tile: tileLabel(k), where: link.wo, target: target.name ?? String(link.pageId) },
          componentId: k.id,
          componentType: k.kindName
        });
      }
    }
  }
};

/**
 * A link field that no query of the page returns, so the target opens unfiltered.
 * Only reported when ALL queries of the page could be read, since the field may come from any tile.
 */
export const ruleLinkFields = (all: Tile[], findings: Finding[]): void => {
  const sqls: string[] = [];
  for (const k of all) {
    for (const key of ['query', 'detailQuery']) {
      const sql = text(k.props[key]);
      if (sql) sqls.push(sql);
    }
  }
  if (sqls.length === 0) return;
  const columnShape = columnsOfAll(sqls);
  if (!columnShape.complete) return;

  for (const k of all) {
    const missingItems = new Set<string>();
    for (const link of linksOf(k)) {
      for (const field of Object.values(link.params)) {
        if (!columnShape.columns.has(field.toLowerCase())) missingItems.add(field);
      }
    }
    if (missingItems.size === 0) continue;
    findings.push({
      rule: 'linkFieldMissing',
      severity: 'hint',
      key: `linkField:${k.path}`,
      text: 'pageCheck.static.linkFieldMissing',
      values: { tile: tileLabel(k), fields: [...missingItems].join(', ') },
      componentId: k.id,
      componentType: k.kindName
    });
  }
};
