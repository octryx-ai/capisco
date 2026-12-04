import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import { offersWidgetEditor } from './model/source';

const WidgetEditorDialog = lazy(() => import('./WidgetEditorDialog'));

/** Ask the editor to open the widget editor for a tile (the query overview's "used by" links). */
export const OPEN_WIDGET_EDITOR = 'appbuilder-open-widget-editor';
export const openWidgetEditor = (componentId: string) =>
  document.dispatchEvent(new CustomEvent(OPEN_WIDGET_EDITOR, { detail: { componentId } }));

/** The tile and the container it sits in directly - top-level containers of the page. */
export const findTile = (containers: unknown, componentId: string): { component: ContainerComponent; containerId: string } | null => {
  if (!Array.isArray(containers)) return null;
  for (const c of containers as Array<{ id: string; components?: ContainerComponent[] }>) {
    const hit = (c.components || []).find(x => x?.id === componentId);
    if (hit) return { component: hit, containerId: c.id };
  }
  return null;
};

const editableTarget = (el: Element | null): boolean =>
  !!el?.closest('input, textarea, select, [contenteditable="true"], .apb-props, [role="dialog"]');

/**
 * Mounted in the App Builder's edit mode: a double-click on a data tile opens its widget editor (Grafana's "edit
 * panel" gesture, our own window), and so does the openWidgetEditor event. Updates go through the store with
 * history, as every change in the properties panel does.
 */
export const WidgetEditorHost: React.FC = () => {
  const [tile, setTile] = useState<{ component: ContainerComponent; containerId: string } | null>(null);
  const datasets = useAppBuilderStore(s => s.datasets);
  useEffect(() => {
    const open = (componentId: string | null | undefined) => {
      if (!componentId) return false;
      const found = findTile(useAppBuilderStore.getState().containers, componentId);
      if (!found || !offersWidgetEditor(found.component.type)) return false;
      setTile(found);
      return true;
    };
    const onDouble = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (editableTarget(target)) return;
      const id = target?.closest?.('[data-component-id]')?.getAttribute('data-component-id');
      if (open(id)) e.preventDefault();
    };
    const onEvent = (e: Event) => { open((e as CustomEvent).detail?.componentId); };
    document.addEventListener('dblclick', onDouble);
    document.addEventListener(OPEN_WIDGET_EDITOR, onEvent);
    return () => { document.removeEventListener('dblclick', onDouble); document.removeEventListener(OPEN_WIDGET_EDITOR, onEvent); };
  }, []);
  if (!tile) return null;
  // the tile as the store has it now (it may have changed since the click)
  const current = findTile(useAppBuilderStore.getState().containers, tile.component.id) || tile;
  return (
    <Suspense fallback={null}>
      <WidgetEditorDialog component={current.component} containerId={current.containerId} datasets={datasets || []}
        onUpdateComponent={(componentId, containerId, updates) =>
          useAppBuilderStore.getState().updateComponent(containerId, componentId, updates, { pushToHistory: true })}
        onClose={() => setTile(null)} />
    </Suspense>
  );
};
