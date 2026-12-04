import axios, { AxiosRequestHeaders } from 'axios';
import type { ContainerComponent } from '../../types';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { fetchPageLayout, savePageLayout } from '../../services/designService';
import { copyOfTile } from './placement';
import { placeInFreeGrid } from '../../freegrid/placement';
import { newGridSection } from '../../freegrid/sections';

/**
 * "Copy to another page": the tile and the page queries it reads go into a new last section of another page's draft,
 * whose layout is read and written as a whole document. The server checks EDIT on save; GET /pages/editable only feeds the list.
 */

export interface EditablePage {
  id: number;
  name: string;
  applicationId?: number | null;
  draftVersionLabel?: string | null;
  activeVersionLabel?: string | null;
}

export const fetchEditablePages = async (backendUrl: string, headers: AxiosRequestHeaders): Promise<EditablePage[]> => {
  const response = await axios.get(`${backendUrl}/api/appbuilder/v2/pages/editable`, { headers, withCredentials: true });
  return Array.isArray(response.data) ? response.data : [];
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The query the tile reads and everything it is derived from, in dependency order (sources first). */
const queryChain = (name: string, queries: Record<string, PageQueryDef>): PageQueryDef[] => {
  const chain: PageQueryDef[] = [];
  const seen = new Set<string>();
  let current: string | undefined = name;
  while (current && queries[current] && !seen.has(current)) {
    seen.add(current);
    chain.unshift(queries[current]);
    current = queries[current].derive?.from;
  }
  return chain;
};

const freeName = (name: string, taken: Set<string>): string => {
  for (let n = 2; ; n++) if (!taken.has(`${name}_${n}`)) return `${name}_${n}`;
};

/** References to a query inside a tile's properties ({{queries.x.data}}, queryName) under a new name. */
const renameIn = (value: unknown, renamed: Record<string, string>): unknown => {
  const names = Object.keys(renamed);
  if (!names.length) return value;
  let text = JSON.stringify(value);
  for (const old of names) text = text.split(`queries.${old}.`).join(`queries.${renamed[old]}.`);
  return JSON.parse(text);
};

/**
 * The target document with the tile copied in. Queries the target already has with the same definition are reused;
 * a different query of the same name keeps its name and the copy gets a free one (name_2, ...).
 */
export const withTileCopied = (document: Record<string, unknown>, tile: ContainerComponent, sourceQueries: Record<string, PageQueryDef>) => {
  const targetQueries: PageQueryDef[] = Array.isArray(document.queries) ? [...(document.queries as PageQueryDef[])] : [];
  const taken = new Set(targetQueries.map(q => q.name));
  const renamed: Record<string, string> = {};
  const added: PageQueryDef[] = [];
  const name = String(tile.properties?.queryName || '').trim();
  for (const def of name ? queryChain(name, sourceQueries) : []) {
    const from = def.derive?.from;
    const candidate: PageQueryDef = from && renamed[from] ? { ...def, derive: { ...def.derive!, from: renamed[from] } } : def;
    const existing = targetQueries.find(q => q.name === def.name);
    if (existing && same(existing, candidate)) continue;
    if (existing) {
      const fresh = freeName(def.name, taken);
      renamed[def.name] = fresh;
      taken.add(fresh);
      added.push({ ...candidate, name: fresh });
    } else {
      taken.add(def.name);
      added.push(candidate);
    }
  }

  const copy = copyOfTile(tile);
  const { column: _c, columnSpan: _s, columnRow: _r, columnRowSpan: _rs, gridX: _x, gridY: _y, ...rest } = copy;
  const properties = renameIn({ ...(rest.properties || {}) }, renamed) as Record<string, any>;
  delete properties.sectionTab;
  if (name && renamed[name]) properties.queryName = renamed[name];
  // a new section on the free grid; a tile from a columns page keeps its authored height
  const tileCopy: ContainerComponent = {
    ...rest,
    properties,
    ...(rest.gridHeight === undefined && rest.flowHeight ? { gridHeight: rest.flowHeight + 12 } : {})
  };
  const section = placeInFreeGrid(newGridSection(), tileCopy);
  const placed = section.components[0];
  const containers = Array.isArray(document.containers) ? document.containers : [];
  const next: Record<string, unknown> = { ...document, containers: [...containers, section] };
  if (added.length || 'queries' in document) next.queries = [...targetQueries, ...added];
  return { document: next, tileId: placed.id, renamed };
};

export const copyTileToPage = async (o: {
  backendUrl: string;
  headers: AxiosRequestHeaders;
  targetPageId: number | string;
  tile: ContainerComponent;
  queries: Record<string, PageQueryDef>;
  author?: string;
  comment?: string;
}) => {
  const payload = await fetchPageLayout(o.backendUrl, o.headers, String(o.targetPageId));
  let document: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(payload?.layoutJson || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) document = parsed;
  } catch {
    document = {};
  }
  const result = withTileCopied(document, o.tile, o.queries);
  await savePageLayout(o.backendUrl, o.headers, String(o.targetPageId), JSON.stringify(result.document, null, 2), { author: o.author, comment: o.comment });
  return result;
};
