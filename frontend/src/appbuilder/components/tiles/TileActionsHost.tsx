import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppBuilderStore } from '../../store';
import type { Container, ContainerComponent } from '../../types';
import { findTile } from '../widgeteditor/WidgetEditorHost';
import { offersWidgetEditor } from '../widgeteditor/model/source';
import type { AddTileDetail, TileActionDetail } from './tileEvents';
import { ADD_TILE, TILE_ACTION, requestTileAction } from './tileEvents';
import type { RemovedTile } from './placement';
import { duplicateTile, newTileId, placeTile, removeTile, restoreTile, withStartSize } from './placement';
import { CopyToPageDialog } from './CopyToPageDialog';
import { newGridSection } from '../../freegrid/sections';
import { TileDataDialog, TileLargeDialog } from './TileDialogs';
import './tiles.css';

const WidgetEditorDialog = lazy(() => import('../widgeteditor/WidgetEditorDialog'));

/** How long "Removed - Undo" stays. */
const UNDO_MS = 10000;

type Open =
  | { kind: 'large' | 'data' | 'copy'; component: ContainerComponent; containerId: string }
  | { kind: 'edit'; component: ContainerComponent; containerId: string }
  | { kind: 'add'; component: ContainerComponent; target: AddTileDetail };

/** The section a new tile goes to when nothing says where: the selected one, else the last section with tiles. */
const targetContainer = (containers: Container[], selectedId: string | null): Container | null => {
  const selected = selectedId ? containers.find(c => c.id === selectedId) : undefined;
  if (selected) return selected;
  for (let i = containers.length - 1; i >= 0; i--) if (!containers[i].repeatQuery) return containers[i];
  return null;
};

/** A section for the first tile of an empty page: the free grid (freegrid/sections). */
export const newSection = (): Container => newGridSection();

const editableTarget = (el: Element | null): boolean =>
  !!el?.closest('input, textarea, select, [contenteditable="true"], .apb-props, [role="dialog"], [role="menu"]');

/**
 * Carries out what a tile's menu asks for and what "Add tile" starts - mounted once in the App Builder. Every
 * change goes through the store with history, so Ctrl+Z works as for any other edit; removing additionally offers
 * "Undo" for a few seconds.
 */
export const TileActionsHost: React.FC<{ pageId?: string }> = ({ pageId }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open | null>(null);
  const [removed, setRemoved] = useState<RemovedTile | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datasets = useAppBuilderStore(s => s.datasets);

  const select = (containerId: string, componentId: string) => {
    const store = useAppBuilderStore.getState();
    store.selectContainer(containerId, { resetComponentSelection: false });
    store.selectComponent({ containerId, componentId }, { replace: true });
  };

  const focusTile = (componentId: string) =>
    requestAnimationFrame(() => (document.querySelector(`[data-component-id="${CSS.escape(componentId)}"]`) as HTMLElement | null)?.focus?.());

  const act = useCallback((detail: TileActionDetail) => {
    const store = useAppBuilderStore.getState();
    const found = findTile(store.containers, detail.componentId);
    if (!found) return;
    const { component, containerId } = found;
    switch (detail.action) {
      case 'edit':
        if (store.mode !== 'edit') store.setMode('edit');
        if (offersWidgetEditor(component.type)) {
          setOpen({ kind: 'edit', component, containerId });
          return;
        }
        // tiles the widget editor does not serve (texts, buttons, filters ...): their properties panel
        select(containerId, component.id);
        store.setActiveSidebar('properties');
        store.toggleRightPanel(true);
        return;
      case 'duplicate': {
        let copyId: string | null = null;
        store.updateContainer(
          containerId,
          container => {
            const result = duplicateTile(container, component.id);
            copyId = result?.copy.id ?? null;
            return result ? result.container : container;
          },
          { pushToHistory: true }
        );
        if (copyId) {
          select(containerId, copyId);
          focusTile(copyId);
        }
        return;
      }
      case 'remove': {
        let gone: RemovedTile | null = null;
        store.updateContainer(
          containerId,
          container => {
            const result = removeTile(container, component.id);
            gone = result?.removed ?? null;
            return result ? result.container : container;
          },
          { pushToHistory: true }
        );
        store.syncSelectionWithContainers();
        if (gone) {
          setRemoved(gone);
          if (undoTimer.current) clearTimeout(undoTimer.current);
          undoTimer.current = setTimeout(() => setRemoved(null), UNDO_MS);
        }
        return;
      }
      case 'copyToPage':
        setOpen({ kind: 'copy', component, containerId });
        return;
      case 'fullscreen':
        setOpen({ kind: 'large', component, containerId });
        return;
      case 'data':
        setOpen({ kind: 'data', component, containerId });
        return;
    }
  }, []);

  const startAdd = useCallback((target: AddTileDetail) => {
    const store = useAppBuilderStore.getState();
    if (store.mode !== 'edit') store.setMode('edit');
    const draft: ContainerComponent = { id: newTileId('chart'), type: 'chart', content: '', properties: {} };
    setOpen({ kind: 'add', component: draft, target });
  }, []);

  useEffect(() => {
    const onAction = (e: Event) => act((e as CustomEvent<TileActionDetail>).detail);
    const onAdd = (e: Event) => startAdd((e as CustomEvent<AddTileDetail>).detail || {});
    // E (edit) and Delete (remove, with undo) on a focused tile; a double-click on a tile the widget editor does
    // not serve opens its properties (data tiles: WidgetEditorHost)
    const onKey = (e: KeyboardEvent) => {
      if (useAppBuilderStore.getState().mode !== 'edit' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tile = e.target as HTMLElement | null;
      if (!tile?.matches?.('.apb-tile[data-tile-edit="true"]')) return;
      const id = tile.getAttribute('data-component-id');
      const found = id ? findTile(useAppBuilderStore.getState().containers, id) : null;
      if (!found) return;
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
        e.preventDefault();
        act({ action: 'edit', componentId: found.component.id, containerId: found.containerId });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        act({ action: 'remove', componentId: found.component.id, containerId: found.containerId });
      }
    };
    const onDouble = (e: MouseEvent) => {
      if (useAppBuilderStore.getState().mode !== 'edit' || editableTarget(e.target as Element)) return;
      const id = (e.target as Element | null)?.closest?.('[data-component-id]')?.getAttribute('data-component-id');
      const found = id ? findTile(useAppBuilderStore.getState().containers, id) : null;
      if (found && !offersWidgetEditor(found.component.type)) requestTileAction('edit', found.component.id, found.containerId);
    };
    document.addEventListener(TILE_ACTION, onAction);
    document.addEventListener(ADD_TILE, onAdd);
    document.addEventListener('keydown', onKey);
    document.addEventListener('dblclick', onDouble);
    return () => {
      document.removeEventListener(TILE_ACTION, onAction);
      document.removeEventListener(ADD_TILE, onAdd);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('dblclick', onDouble);
    };
  }, [act, startAdd]);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );

  const undo = () => {
    if (!removed) return;
    const store = useAppBuilderStore.getState();
    if (store.containers.some(c => c.id === removed.containerId)) {
      store.updateContainer(removed.containerId, container => restoreTile(container, removed), { pushToHistory: true });
      select(removed.containerId, removed.component.id);
      focusTile(removed.component.id);
    }
    setRemoved(null);
  };

  /** "Add tile" applied: the tile goes where it was asked for (a new section when the page has none). */
  const insert = (draft: ContainerComponent, target: AddTileDetail, updates: Partial<ContainerComponent>) => {
    const store = useAppBuilderStore.getState();
    const tile: ContainerComponent = {
      ...draft,
      ...updates,
      properties: { ...(draft.properties || {}), ...(updates.properties || {}), ...(target.sectionTab ? { sectionTab: target.sectionTab } : {}) }
    };
    let container =
      (target.containerId && store.containers.find(c => c.id === target.containerId)) || targetContainer(store.containers, store.selectedContainerId);
    if (!container) {
      container = newSection();
      store.setContainers([...store.containers, placeTile(container, withStartSize(tile, container))], { pushToHistory: true, syncSelection: true });
    } else {
      const sized = withStartSize(tile, container);
      store.updateContainer(container.id, current => placeTile(current, sized, target.afterId), { pushToHistory: true });
    }
    select(container.id, tile.id);
    focusTile(tile.id);
  };

  const close = () => setOpen(null);

  return (
    <>
      {open?.kind === 'large' && <TileLargeDialog component={open.component} containerId={open.containerId} onClose={close} />}
      {open?.kind === 'data' && <TileDataDialog component={open.component} onClose={close} />}
      {open?.kind === 'copy' && <CopyToPageDialog component={open.component} currentPageId={pageId} onClose={close} />}
      {(open?.kind === 'edit' || open?.kind === 'add') && (
        <Suspense fallback={null}>
          <WidgetEditorDialog
            component={
              open.kind === 'edit' ? findTile(useAppBuilderStore.getState().containers, open.component.id)?.component || open.component : open.component
            }
            containerId={open.kind === 'edit' ? open.containerId : open.target.containerId || ''}
            datasets={datasets || []}
            isNew={open.kind === 'add'}
            onUpdateComponent={(componentId, containerId, updates) => {
              if (open.kind === 'add') insert(open.component, open.target, updates);
              else useAppBuilderStore.getState().updateComponent(containerId, componentId, updates, { pushToHistory: true });
            }}
            onClose={close}
          />
        </Suspense>
      )}
      {removed && (
        <div className="apb-tile-toast" role="status" aria-live="polite">
          <span>{t('tiles.removed', { defaultValue: 'Tile removed' })}</span>
          <button type="button" onClick={undo}>
            {t('tiles.undo', { defaultValue: 'Undo' })}
          </button>
        </div>
      )}
    </>
  );
};
