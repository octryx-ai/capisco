import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical } from 'lucide-react';
import type { ContainerComponent } from '../types';
import { getComponentModule } from '../modules/registry';
import { BoundRender } from '../components/canvas/BoundRender';
import { FlowHeightProvider } from '../components/canvas/flowSizing';
import { TileCondition, TileTools, tileAttributes } from '../components/tiles/TileTools';
import { type Slot } from './slots';

export interface TileActions {
  select: (component: ContainerComponent, options: { append: boolean; toggle: boolean }) => void;
  settings: (component: ContainerComponent) => void;
  key: (event: React.KeyboardEvent, slot: Slot) => void;
  grip: (event: React.PointerEvent, slot: Slot) => void;
  corner: (event: React.PointerEvent, slot: Slot) => void;
}

export interface TileProps {
  component: ContainerComponent;
  module: NonNullable<ReturnType<typeof getComponentModule>>;
  containerId: string;
  editMode: boolean;
  selected: boolean;
  slot: Slot;
  actions: TileActions;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
}

/** One tile: its content at the cell's full size (tables and charts fill it), the tools in edit mode. */
export const FreeGridTile = React.memo<TileProps>(
  ({ component, module, containerId, editMode, selected, slot, actions, onCloneComponent, onDeleteComponent }) => {
    const onSelect = (options: { append: boolean; toggle: boolean }) => actions.select(component, options);
    const onSettings = () => actions.settings(component);
    const { t } = useTranslation();
    const content = useRef<HTMLDivElement>(null);
    const flow = useMemo(() => ({ ref: content, fixed: true }), []);
    const name = t(`palette.type.${component.type}`, { defaultValue: module.label || component.type });
    return (
      <div
        {...tileAttributes(editMode, selected)}
        className="apb-tile apb-fg-tile"
        data-component-id={component.id}
        data-component-type={component.type}
        onKeyDown={event => actions.key(event, slot)}
        onClick={event => {
          event.stopPropagation();
          onSelect({ append: event.metaKey || event.ctrlKey || event.shiftKey, toggle: event.metaKey || event.ctrlKey });
        }}
      >
        <TileTools
          component={component}
          containerId={containerId}
          module={module}
          editMode={editMode}
          onSettings={onSettings}
          dragHandle={
            <button
              type="button"
              className="apb-tile-strip__drag apb-fg-grip"
              onPointerDown={event => actions.grip(event, slot)}
              onClick={event => event.stopPropagation()}
              aria-label={t('freeGrid.dragTile', { defaultValue: 'Move {{name}} (or focus the tile and use the arrow keys)', name })}
              title={t('freeGrid.dragTile', { defaultValue: 'Move {{name}} (or focus the tile and use the arrow keys)', name })}
            >
              <GripVertical size={12} aria-hidden="true" />
            </button>
          }
        />
        <TileCondition component={component} editMode={editMode} />
        <FlowHeightProvider value={flow}>
          <div ref={content} className="apb-fg-content" data-flow-height="fixed">
            <BoundRender
              module={module}
              rprops={{
                component,
                editMode,
                containerId,
                onClick: () => onSelect({ append: false, toggle: false }),
                onOpenSettings: onSettings,
                onCopyComponent: onCloneComponent ? (comp: ContainerComponent, destination: string) => onCloneComponent(comp.id, destination) : undefined,
                onDeleteComponent: onDeleteComponent ? (id: string, container: string) => onDeleteComponent(id, container) : undefined
              }}
            />
          </div>
        </FlowHeightProvider>
        {editMode && (
          <span
            className="apb-fg-corner"
            role="presentation"
            onPointerDown={event => actions.corner(event, slot)}
            onClick={event => event.stopPropagation()}
            title={t('freeGrid.resizeTile', { defaultValue: 'Drag to resize (or Shift + arrow keys)' })}
          />
        )}
      </div>
    );
  }
);
FreeGridTile.displayName = 'FreeGridTile';
