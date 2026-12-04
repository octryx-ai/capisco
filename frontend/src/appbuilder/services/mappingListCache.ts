import i18next from 'i18next';
import { translatableListItems } from '../utils/layoutTranslation';
import axios from 'axios';
import { useEffect, useMemo, useState } from 'react';
import MappingListService, { MappingItemDto, MappingListDto, setAuthContext } from './MappingListService';
import { getBackendUrl, getAuthHeaders } from '../utils/backend';

/**
 * The one cached read access to mapping lists for every widget, in services/ so all modules share it: one request per
 * list, a subscription for redrawing and the value -> item lookup. MappingListService stays the uncached server
 * boundary (reads and writes), and filtering or sorting items is an explicit extra (activeMappingItems).
 */

/** Loaded lists by id. A mapping list rarely changes. */
const itemCache = new Map<string, MappingItemDto[]>();
const pending = new Map<string, Promise<MappingItemDto[]>>();
const subscribers = new Set<() => void>();

/**
 * When a load last failed, by id. A failure is NOT a result and therefore does
 * not go into itemCache - it only holds the next attempt back for a moment.
 */
const lastFailure = new Map<string, number>();

/**
 * How long a failed list stays untried: zero would hit a failing server once per painted cell, a long pause would show
 * raw codes until reload. Two seconds is longer than a repaint and shorter than a user's next click.
 */
const RETRY_AFTER_MS = 2000;

/** The loaded list without triggering a load. undefined = not here yet. */
export const cachedMappingItems = (mappingListId: string): MappingItemDto[] | undefined =>
  itemCache.get(String(mappingListId || '').trim());

/** Reports that a list has arrived, so tiles rendered before it can redraw with labels instead of raw values. */
export const subscribeMappingLists = (callback: () => void): (() => void) => {
  subscribers.add(callback);
  return () => { subscribers.delete(callback); };
};

const notify = () => { subscribers.forEach(cb => cb()); };

/**
 * Drops cached lists, for tests and for the list editor (components/ListManagement calls it after save and delete).
 * Without an id everything goes.
 */
export const forgetMappingLists = (mappingListId?: string): void => {
  if (mappingListId === undefined) {
    itemCache.clear();
    pending.clear();
    lastFailure.clear();
  } else {
    const id = String(mappingListId).trim();
    itemCache.delete(id);
    pending.delete(id);
    lastFailure.delete(id);
  }
  notify();
};

/**
 * The raw items of a mapping list, cached once they arrive; a failure is not cached as an empty list, which would hide
 * labels for the whole session. Instead it is remembered as a failure for RETRY_AFTER_MS (answering the empty list
 * without a request), then the next caller tries again.
 */
/** Typed list texts point at their registered translation (list.<list>.<code>.display|text). */
const withTranslations = (list: MappingListDto | undefined | null): MappingItemDto[] => {
  const items = (list?.items || []) as MappingItemDto[];
  // A translation problem must never cost the list itself.
  if (typeof (i18next as any)?.exists !== 'function') return items;
  try {
    return translatableListItems(list?.name, items, key => i18next.exists(key, { keySeparator: false } as any));
  } catch {
    return items;
  }
};

export const loadMappingItems = (mappingListId: string): Promise<MappingItemDto[]> => {
  const id = String(mappingListId || '').trim();
  if (!id) return Promise.resolve([]);
  const known = itemCache.get(id);
  if (known) return Promise.resolve(known);
  const running = pending.get(id);
  if (running) return running;

  const failedAt = lastFailure.get(id);
  if (failedAt !== undefined && Date.now() - failedAt < RETRY_AFTER_MS) {
    return Promise.resolve([] as MappingItemDto[]);
  }

  const numeric = parseInt(id, 10);
  if (Number.isNaN(numeric)) return Promise.resolve([]);

  // The service does not know the way to the server by itself; setting it is
  // idempotent and therefore happens here instead of in a startup script.
  setAuthContext(() => getBackendUrl(), () => getAuthHeaders());

  const run = MappingListService.getMappingListById(numeric)
    .then((list: MappingListDto) => {
      const items = withTranslations(list);
      itemCache.set(id, items);
      lastFailure.delete(id);
      pending.delete(id);
      notify();
      return items;
    })
    .catch((error: unknown) => {
      lastFailure.set(id, Date.now());
      pending.delete(id);
      // Silence was half the defect: the tiles fell back to raw values and
      // nothing said why. One line per failed attempt, not per cell.
      console.warn(`Mapping list ${id} could not be loaded:`, error);
      notify();
      return [] as MappingItemDto[];
    });
  pending.set(id, run);
  return run;
};

/** Required reference consumers distinguish a failed load from a valid empty list. */
export const loadRequiredMappingItems = async (mappingListId: string): Promise<MappingItemDto[]> => {
  const items = await loadMappingItems(mappingListId);
  if (cachedMappingItems(mappingListId) === undefined) throw new Error('Required reference list unavailable');
  return items;
};

/**
 * Several lists in one request for the layout prefetch: lists cached or in flight are skipped, and the rest share one
 * pending load so cells asking meanwhile wait for it. Ids missing from the answer count as failed and are retried after
 * the usual pause.
 */
export const loadMappingItemsBatch = (mappingListIds: string[]): Promise<void> => {
  const wanted = Array.from(new Set(mappingListIds.map(i => String(i || '').trim())))
    .filter(id => id && !itemCache.has(id) && !pending.has(id) && !Number.isNaN(parseInt(id, 10)));
  if (wanted.length === 0) return Promise.resolve();
  if (wanted.length === 1) return loadMappingItems(wanted[0]).then(() => undefined);

  const request = axios.get(`${getBackendUrl()}/api/appbuilder/mapping-lists/batch`, {
    params: { ids: wanted.join(',') },
    headers: getAuthHeaders(),
    withCredentials: true
  }).then((response) => {
    const byId = new Map<string, MappingItemDto[]>();
    (Array.isArray(response.data) ? response.data : []).forEach((list: MappingListDto) => {
      if (list && list.id !== undefined && list.id !== null) byId.set(String(list.id), withTranslations(list));
    });
    return byId;
  });
  wanted.forEach((id) => {
    const run = request
      .then((byId) => {
        const items = byId.get(id);
        pending.delete(id);
        if (items === undefined) {
          lastFailure.set(id, Date.now());
          return [] as MappingItemDto[];
        }
        itemCache.set(id, items);
        lastFailure.delete(id);
        return items;
      })
      .catch(() => {
        pending.delete(id);
        lastFailure.set(id, Date.now());
        return [] as MappingItemDto[];
      });
    pending.set(id, run);
  });
  return request
    .catch((error) => { console.warn('Mapping lists could not be loaded in one request:', error); })
    .then(() => Promise.all(wanted.map(id => pending.get(id))))
    .then(() => notify());
};

/**
 * Active items in the order the editor shows them, for widgets that display the list itself. Resolving a single value
 * uses every item, including disabled ones, because data may still contain their codes.
 */
export const activeMappingItems = (items: MappingItemDto[]): MappingItemDto[] =>
  [...items]
    .filter(i => i && i.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

/** A value as text, or null if nothing usable remains. */
const asLookupText = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
};

/** Every value an item can be found under. */
const sourceValuesOf = (item: MappingItemDto): string[] => {
  const values: string[] = [];
  const single = asLookupText(item.sourceValue);
  if (single) values.push(single);
  if (Array.isArray(item.sourceValues)) {
    item.sourceValues.forEach(v => {
      const clean = asLookupText(v);
      if (clean) values.push(clean);
    });
  }
  return values;
};

/**
 * The item for a raw value: exact spelling first, then ignoring case. Exact first keeps every earlier hit on the same
 * item; the loose pass only fills what did not match.
 */
/**
 * Per list a value -> item index, built once, because the lookup runs once per painted cell. The first item in list
 * order wins (exact before case-insensitive), keyed on the cached array so a reloaded list gets a fresh index.
 */
const lookupIndex = new WeakMap<MappingItemDto[], { exact: Map<string, MappingItemDto>; loose: Map<string, MappingItemDto> }>();

const indexOf = (items: MappingItemDto[]) => {
  let index = lookupIndex.get(items);
  if (!index) {
    const exact = new Map<string, MappingItemDto>();
    const loose = new Map<string, MappingItemDto>();
    for (const item of items) {
      if (!item) continue;
      for (const v of sourceValuesOf(item)) {
        if (!exact.has(v)) exact.set(v, item);
        const l = v.toLowerCase();
        if (!loose.has(l)) loose.set(l, item);
      }
    }
    index = { exact, loose };
    lookupIndex.set(items, index);
  }
  return index;
};

export const findMappingItem = (
  items: MappingItemDto[] | undefined,
  rawValue: unknown
): MappingItemDto | undefined => {
  const wanted = asLookupText(rawValue);
  if (!wanted || !items || items.length === 0) return undefined;
  const index = indexOf(items);
  return index.exact.get(wanted) ?? index.loose.get(wanted.toLowerCase());
};

/**
 * A mapping list for a component: loads on demand and redraws once it arrives. Without an id nothing is loaded and the
 * list is empty.
 */
export const useMappingItems = (mappingListId: string): MappingItemDto[] => {
  const id = String(mappingListId || '').trim();
  const [, redraw] = useState(0);

  useEffect(() => {
    if (!id) return;
    return subscribeMappingLists(() => redraw(n => n + 1));
  }, [id]);

  // Deliberately without a dependency list: a tile still missing its list asks again on the next repaint, so a lost
  // request does not leave raw values until reload. No timer runs; loadMappingItems holds the attempt back until its
  // pause has passed.
  useEffect(() => {
    if (!id || cachedMappingItems(id)) return;
    void loadMappingItems(id);
  });

  // The cache hands back the SAME array on every call. The result depends on
  // it: the tiles put their useMemo on this, and a new array on every render
  // would make all of them recompute for nothing.
  const loaded = id ? cachedMappingItems(id) : undefined;
  return useMemo(() => loaded || [], [loaded]);
};
