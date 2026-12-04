/**
 * Turns the backend's dashboard plan into a page layout, building each widget from its module's createNew so the result
 * is an ordinary editable page; pure and deterministic, which keeps the preview trustworthy. Single values become a KPI
 * strip on top, charts go two per row and tables full width, keeping the requested order within each band.
 */
import { createComponentInstance } from '../constants/starterBlueprints';
import { checkStatic, Finding } from '../utils/pageCheckStatic';
import type { Container, ContainerComponent } from '../types';

export type PlanWidget = 'bignumber' | 'chart' | 'aggrid' | 'heatmap' | 'histogram';

export interface PlanQuery {
  name: string;
  datasetId: string | number;
  kind?: 'sql';
  sql: string;
}

export interface PlanTile {
  id: string;
  widget: PlanWidget;
  /** chart only: bar | line | pie */
  variant?: string;
  label: string;
  query: PlanQuery;
  /** Widget properties that bind the query's columns, e.g. { xField, yFields }. */
  fields: Record<string, string>;
}

export interface GeneratePlan {
  arrangement?: string;
  tiles: PlanTile[];
}

export interface ComposeResult {
  layout: Record<string, any>;
  added: { componentId: string; type: string; label: string; containerId: string }[];
  /** Findings of the static page check that concern the added widgets. */
  checks: Finding[];
}

type Band = 'kpi' | 'chart' | 'table';

const bandOf = (tile: PlanTile): Band =>
  tile.widget === 'bignumber' ? 'kpi' : tile.widget === 'aggrid' ? 'table' : 'chart';

/** Widget properties for one tile: title, query binding, field binding. */
const propertiesOf = (tile: PlanTile): Record<string, any> => {
  const base: Record<string, any> = { queryName: tile.query.name, query: '', ...tile.fields };
  switch (tile.widget) {
    case 'bignumber':
      return { ...base, label: tile.label, value: '' };
    case 'chart':
      return { ...base, chartType: tile.variant || 'bar' };
    case 'aggrid':
      // The module default carries a sample "SELECT * FROM table"; the page query replaces it.
      return { ...base, query: '' };
    default:
      return { ...base, title: tile.label };
  }
};

const safeId = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 48) || 'tile';

const componentOf = (tile: PlanTile, column: number): ContainerComponent => {
  const component = createComponentInstance(tile.widget, { column, overrides: propertiesOf(tile) });
  return {
    ...component,
    id: `gen-${safeId(tile.id)}`,
    // Most data widgets show `content` as their title (chart, AG Grid).
    content: tile.label
  } as ContainerComponent;
};

const container = (id: string, columns: number, components: ContainerComponent[]): Container => ({
  id,
  type: 'container',
  layout: columns === 1 ? 'full-width' : 'columns',
  layoutType: columns === 1 ? 'full-width' : 'columns',
  ...(columns > 1 ? { columnCount: columns, columnWidths: Array(columns).fill('1').join(','), minColumnWidth: 240, columnGap: 12 } : {}),
  components
} as unknown as Container);

/** Query names must stay unique on the page: a clash gets a numbered suffix. */
const uniqueQueries = (tiles: PlanTile[], existing: Set<string>): PlanTile[] =>
  tiles.map((tile) => {
    let name = tile.query.name;
    for (let n = 2; existing.has(name); n++) name = `${tile.query.name}_${n}`;
    existing.add(name);
    return name === tile.query.name ? tile : { ...tile, query: { ...tile.query, name } };
  });

export const composeLayout = (plan: GeneratePlan, current: Record<string, any> | null): ComposeResult => {
  const base = current ? JSON.parse(JSON.stringify(current)) : { version: 1, settings: {}, containers: [], queries: [] };
  base.containers = Array.isArray(base.containers) ? base.containers : [];
  base.queries = Array.isArray(base.queries) ? base.queries : [];

  const tiles = uniqueQueries(plan.tiles || [], new Set(base.queries.map((q: any) => String(q?.name))));
  const bands: Record<Band, PlanTile[]> = { kpi: [], chart: [], table: [] };
  tiles.forEach((tile) => bands[bandOf(tile)].push(tile));

  // Container ids derive from the first tile of the band: stable across re-renders of the same plan.
  const added: ComposeResult['added'] = [];
  const containers: Container[] = [];
  const place = (band: Band, columns: number) => {
    const list = bands[band];
    for (let i = 0; i < list.length; i += columns) {
      const row = list.slice(i, i + columns);
      const id = `gen-${band}-${safeId(row[0].id)}`;
      const width = band === 'table' ? 1 : columns;
      const components = row.map((tile, index) => componentOf(tile, width === 1 ? 0 : index));
      containers.push(container(id, width, components));
      components.forEach((c, index) => added.push({ componentId: c.id, type: row[index].widget, label: row[index].label, containerId: id }));
    }
  };
  place('kpi', Math.min(4, Math.max(1, bands.kpi.length)));
  place('chart', 2);
  place('table', 1);

  base.containers = [...base.containers, ...containers];
  base.queries = [...base.queries, ...tiles.map((t) => ({ kind: 'sql', ...t.query }))];

  const ids = new Set(added.map((a) => a.componentId));
  const checks = checkStatic(base).filter((f) => !!f.componentId && ids.has(f.componentId));
  return { layout: base, added, checks };
};

export default composeLayout;
