import { useAppBuilderStore } from '../store';
import type { PageQueryDef } from '../store/slices/pageQuerySlice';
import type { Container, ContainerComponent } from '../types';
import type { AddTileDetail } from '../components/tiles/tileEvents';
import { placeTile, withStartSize } from '../components/tiles/placement';
import { newSection, withGridSize } from './section';
import { isFreeGrid } from '../freegrid/model';
import type { PageFiltersDef } from '../pagefilters/model';
import { parsePageFilters } from '../pagefilters/model';
import { savePageFilters } from '../pagefilters/actions';

/**
 * Puts what a template or an import produced onto the page in the editor - through the store with history, as every
 * other edit. Nothing is saved or published here: the page bar then says "Unsaved changes", Save keeps a draft.
 */


/** The section new tiles go to when nothing says where: the selected one, else the last one with tiles. */
const targetOf = (containers: Container[], selectedId: string | null): Container | null => {
  const selected = selectedId ? containers.find(c => c.id === selectedId) : undefined;
  if (selected) return selected;
  for (let i = containers.length - 1; i >= 0; i--) if (!containers[i].repeatQuery) return containers[i];
  return null;
};

/** Query names on the page and the ones new queries take - nothing is ever renamed or replaced. */
export const takenNames = (): string[] => Object.keys(useAppBuilderStore.getState().pageQueries || {});

const addQueries = (queries: PageQueryDef[]) => {
  if (!queries.length) return;
  const store = useAppBuilderStore.getState();
  const existing = Object.values(store.pageQueries || {});
  const names = new Set(existing.map(q => q.name));
  store.setPageQueries([...existing, ...queries.filter(q => !names.has(q.name))]);
};

/**
 * Merges a header into the page's: a page without one takes it as it is; a page with one keeps its time range and
 * live update and gains the filters it does not have yet (by name). Returns what the page has afterwards.
 */
export const mergeHeader = (current: PageFiltersDef | null, incoming: PageFiltersDef | null): PageFiltersDef | null => {
  if (!incoming) return current;
  if (!current) return incoming;
  const names = new Set((current.filters || []).map(f => f.name));
  const added = (incoming.filters || []).filter(f => !names.has(f.name));
  return added.length ? { ...current, filters: [...(current.filters || []), ...added] } : current;
};

const runAll = (queries: PageQueryDef[]) => {
  const store = useAppBuilderStore.getState();
  for (const q of queries) if (store.pageQueries[q.name]) void store.runPageQuery(q.name, { force: true });
};

const focus = (componentId: string, containerId: string) => {
  const store = useAppBuilderStore.getState();
  store.selectContainer(containerId, { resetComponentSelection: false });
  store.selectComponent({ containerId, componentId }, { replace: true });
};

/** "Add tile" with a template: the tiles go where the tile was asked for, one after the other. */
export const insertTiles = (tiles: ContainerComponent[], queries: PageQueryDef[], target: AddTileDetail, header?: PageFiltersDef | null) => {
  if (!tiles.length) return;
  const store = useAppBuilderStore.getState();
  if (header) savePageFilters(mergeHeader(parsePageFilters(store.settings), header));
  addQueries(queries);
  const withTab = (tile: ContainerComponent): ContainerComponent =>
    target.sectionTab ? { ...tile, properties: { ...(tile.properties || {}), sectionTab: target.sectionTab } } : tile;
  let container = (target.containerId && store.containers.find(c => c.id === target.containerId)) || targetOf(store.containers, store.selectedContainerId);
  const fresh = !container;
  if (!container) container = newSection();
  let after = target.afterId;
  let placed: Container = container;
  for (const tile of tiles) {
    const sized = isFreeGrid(placed) ? withGridSize(withTab(tile)) : withStartSize(withTab(tile), placed);
    placed = placeTile(placed, sized, after);
    after = tile.id;
  }
  if (fresh) store.setContainers([...store.containers, placed], { pushToHistory: true, syncSelection: true });
  else store.updateContainer(container.id, () => placed, { pushToHistory: true });
  focus(tiles[0].id, placed.id);
  runAll(queries);
};

/**
 * A new page from templates, or an imported dashboard: whole sections at the end of the page (12 columns, in rows),
 * and the header when the page has none yet (else merged, mergeHeader).
 */
export const appendSections = (sections: Container[], queries: PageQueryDef[], header: PageFiltersDef | null) => {
  if (!sections.length && !queries.length && !header) return;
  const store = useAppBuilderStore.getState();
  if (header) savePageFilters(mergeHeader(parsePageFilters(store.settings), header));
  addQueries(queries);
  if (sections.length) {
    store.setContainers([...store.containers, ...sections], { pushToHistory: true, syncSelection: true });
    const first = sections.find(s => s.components?.length);
    if (first) focus(first.components[0].id, first.id);
  }
  runAll(queries);
};

/** A new section of the tiles, placed one after the other as "Add tile" places them (free grid, rows fill up). */
export const sectionOf = (tiles: ContainerComponent[]): Container => {
  let section: Container = newSection();
  let after: string | undefined;
  for (const tile of tiles) {
    section = placeTile(section, withGridSize(tile), after);
    after = tile.id;
  }
  return section;
};
