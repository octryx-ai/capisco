import { useSyncExternalStore } from 'react';
import type { AddTileDetail } from '../components/tiles/tileEvents';

/**
 * How the builder asks for templates: an event the StartersHost carries out (as "Add tile" is
 * an event the TileActionsHost carries out), so the tile editor, the page bar and a URL can start it alike.
 */

export type StartTab = 'tile' | 'templates';

export const OPEN_STARTERS = 'appbuilder-open-starters';

export interface StartersDetail {
  tab: Exclude<StartTab, 'tile'>;
  /** where tiles go (Add tile in a section, after a tile); none = the page */
  target?: AddTileDetail;
  /** a new page: whole sections and the header (time range & filters) */
  page?: boolean;
}

export const openStarters = (detail: StartersDetail) =>
  document.dispatchEvent(new CustomEvent<StartersDetail>(OPEN_STARTERS, { detail }));

/**
 * Where the last "Add tile" asked the tile to go (the StartersHost listens to ADD_TILE): a template chosen in that
 * tile editor puts its tiles there - in that section, after that tile.
 */
let lastTarget: AddTileDetail = {};
export const rememberAddTarget = (target: AddTileDetail | undefined) => { lastTarget = target || {}; };
export const lastAddTarget = (): AddTileDetail => lastTarget;

/**
 * Who may use them on this page, as the server says it (GET /pages/{id}/permissions/mine): templates
 * need EDIT on the page or ADMIN - a caller held to some tenants never has EDIT (AppBuilderPageAccessService).
 * Unknown (no answer yet, an error) is "no": the tabs are not offered.
 */
export interface StartAccess { edit: boolean; admin: boolean }

let access: StartAccess = { edit: false, admin: false };
const listeners = new Set<() => void>();

export const setStartAccess = (next: StartAccess) => {
  if (next.edit === access.edit && next.admin === access.admin) return;
  access = next;
  listeners.forEach(l => l());
};

export const getStartAccess = (): StartAccess => access;

export const useStartAccess = (): StartAccess =>
  useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getStartAccess, getStartAccess);

/** The rights answer of the server -> what the starters offer. Fail closed on anything unexpected. */
export const accessOf = (rights: unknown): StartAccess => {
  const r = rights && typeof rights === 'object' ? rights as Record<string, unknown> : {};
  const admin = r.isAdmin === true;
  return { admin, edit: admin || r.canEdit === true };
};
