import React from 'react';

/**
 * How the tiles talk to the builder: the containers render a tile's menu, the builder's TileActionsHost carries the
 * action out. Events instead of props through every container type - the menu works the same in the columns, the
 * full-width and the free grid container without each of them learning about dialogs.
 */

export type TileAction = 'edit' | 'duplicate' | 'copyToPage' | 'fullscreen' | 'data' | 'remove';

export const TILE_ACTION = 'appbuilder-tile-action';
export const ADD_TILE = 'appbuilder-add-tile';

export interface TileActionDetail { action: TileAction; componentId: string; containerId: string }
/** Where a new tile goes: after a tile ("+" between tiles), at the end of a container, or (nothing) the current one. */
export interface AddTileDetail { containerId?: string; afterId?: string; sectionTab?: string }

export const requestTileAction = (action: TileAction, componentId: string, containerId: string) =>
  document.dispatchEvent(new CustomEvent<TileActionDetail>(TILE_ACTION, { detail: { action, componentId, containerId } }));

export const requestAddTile = (detail: AddTileDetail = {}) =>
  document.dispatchEvent(new CustomEvent<AddTileDetail>(ADD_TILE, { detail }));

/**
 * What the page around the tiles allows. The builder provides it from the page's own rights
 * (GET /pages/{id}/permissions/mine, canEdit - the server decides again on every save); everywhere else - the
 * viewer, a page window - the defaults keep tiles exactly as they were: no menu, nothing to edit.
 */
export interface TileChrome {
  /** may change this page (EDIT) */
  canEdit: boolean;
  /** show the tile menu in view mode too (the builder's view; off in the published viewer) */
  menuInView: boolean;
  /**
   * the page is open in the builder (view or edit): tiles show the page as configured for everyone - a table
   * does not apply the builder user's own saved view (hidden columns, order), so column configuration stays honest
   */
  inBuilder?: boolean;
}

export const TileChromeContext = React.createContext<TileChrome>({ canEdit: false, menuInView: false, inBuilder: false });

/** The entries of a tile's menu, in order. View mode keeps what only looks; editing needs the right to edit. */
export const tileMenuActions = (o: { editMode: boolean; canEdit: boolean; readsData: boolean }): TileAction[] => {
  const look: TileAction[] = ['fullscreen', ...(o.readsData ? ['data' as TileAction] : [])];
  if (!o.canEdit) return look;
  if (!o.editMode) return ['edit', ...look, 'copyToPage'];
  return ['edit', 'duplicate', 'copyToPage', ...look, 'remove'];
};

/** A tile reads rows the menu can show: it names a page query (the page holds its rows). */
export const readsData = (properties: Record<string, any> | undefined): boolean =>
  !!String(properties?.queryName || '').trim();
