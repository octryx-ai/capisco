import { loadMappingItemsBatch } from './mappingListCache';
import { userSettingsService } from './UserSettingsService';

/**
 * Starts what a page's tiles will request as soon as the layout is known, in parallel instead of the chain grid ->
 * filter sets -> query -> reference lists. Fire and forget: on failure the tile simply asks again.
 */
export const prefetchFromLayout = (pageId: string | number, layoutJson: unknown): void => {
  try {
    const layout = typeof layoutJson === 'string' ? JSON.parse(layoutJson) : layoutJson;
    const listIds = new Set<string>();
    const grids = new Set<string>();
    walk(layout, (node) => {
      const id = node.mappingListId;
      if (id !== undefined && id !== null && String(id).trim() !== '') listIds.add(String(id).trim());
      if (node.type === 'aggrid' && typeof node.id === 'string') grids.add(node.id);
    });
    // One request for all lists: one by one they took the browser's
    // connections away from the page's data query (HTTP/1.1, six per host).
    void loadMappingItemsBatch(Array.from(listIds));
    const page = Number(pageId);
    if (Number.isFinite(page) && page > 0) {
      grids.forEach((componentId) => {
        void userSettingsService.getFilterSets(page, componentId).catch(() => undefined);
        void userSettingsService.getTableSettings(page, componentId).catch(() => undefined);
      });
    }
  } catch {
    // an unreadable layout is the page's problem, not the prefetch's
  }
};

/** Every object in the layout, including those inside JSON strings (columnConfigs and the like). */
const walk = (value: unknown, visit: (node: Record<string, any>) => void, depth = 0): void => {
  if (depth > 40 || value === null || value === undefined) return;
  if (typeof value === 'string') {
    const t = value.trim();
    if ((t.startsWith('{') || t.startsWith('[')) && t.length > 1) {
      try { walk(JSON.parse(t), visit, depth + 1); } catch { /* plain text */ }
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v) => walk(v, visit, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    const node = value as Record<string, any>;
    visit(node);
    Object.values(node).forEach((v) => walk(v, visit, depth + 1));
  }
};
