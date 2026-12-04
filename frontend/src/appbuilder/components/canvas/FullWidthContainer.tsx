import './EditorChrome.css';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { appearanceStyle } from '../../utils/containerAppearance';
import { BoundRender } from './BoundRender';
import { Layout, X, Settings, Copy, GripVertical } from 'lucide-react';
import { beginLayoutDrag, draggedLayoutItem, isInteractiveDragTarget, LAYOUT_DRAG_TYPE, moveLayoutItem, reorderLayoutItem } from './layoutEditing';
import { Container, ContainerComponent } from '../../types';
import { getComponentModule } from '../../modules/registry';
import { isVisibleForRoles, getCurrentUserRoles, isVisibleForGroups, getCurrentUserGroups } from '../../utils/textResolve';
import { FlowHeightProvider, useFlowSizing } from './flowSizing';
import { TileCondition, TileTools, tileAttributes } from '../tiles/TileTools';
import { AddTileSlot } from '../tiles/AddTileSlot';

interface FullWidthContainerProps {
  container: Container;
  onContainerClick: (container: Container) => void;
  onContainerSettings?: (container: Container) => void;
  isSelected: boolean;
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteContainer?: (containerId: string) => void;
  onCloneContainer?: (containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onUpdateContainer?: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  editMode: boolean;
  onExternalDrop?: (event: React.DragEvent, containerId: string) => void;
}

export const FullWidthContainer: React.FC<FullWidthContainerProps> = ({
  container,
  onContainerClick,
  onContainerSettings,
  isSelected,
  onComponentSelect,
  onComponentSettingsClick,
  onDeleteContainer,
  onCloneContainer,
  onDeleteComponent,
  onCloneComponent,
  onUpdateContainer,
  onUpdateComponent,
  selectedComponentId,
  selectedComponentIds,
  editMode,
  onExternalDrop
}) => {
  const { t } = useTranslation();
  // Handle container click
  const handleContainerClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onContainerClick(container);
    },
    [onContainerClick, container]
  );

  // Handle drag over (for dropping new components)
  const handleDragOver = useCallback(
    (event: React.DragEvent) => {
      if (!editMode) {
        return;
      }
      // Allow drop - we'll validate the data in the drop handler
      event.preventDefault();
      event.dataTransfer.dropEffect = Array.from(event.dataTransfer.types).includes(LAYOUT_DRAG_TYPE) ? 'move' : 'copy';
    },
    [editMode]
  );

  // Handle drop (for adding new components)
  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      if (!editMode) return;
      const isNew = event.dataTransfer.getData('isNew') === 'true';
      if (isNew) {
        event.preventDefault();
        event.stopPropagation();
        onExternalDrop?.(event, container.id);
        return;
      }
      const componentId = draggedLayoutItem(event.dataTransfer, container.id);
      if (!componentId || !onUpdateContainer) return;
      event.preventDefault();
      event.stopPropagation();
      const tiles = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-full-width-item]'));
      const before =
        tiles
          .filter(tile => tile.dataset.fullWidthItem !== componentId)
          .find(tile => {
            const rect = tile.getBoundingClientRect();
            return event.clientY < rect.top + rect.height / 2;
          })?.dataset.fullWidthItem ?? null;
      const components = reorderLayoutItem(container.components, componentId, before);
      if (components !== container.components) onUpdateContainer(container.id, { components });
    },
    [editMode, onExternalDrop, container, onUpdateContainer]
  );

  const moveByKeyboard = (id: string, delta: -1 | 1) => {
    const components = moveLayoutItem(container.components, id, delta);
    if (components !== container.components) onUpdateContainer?.(container.id, { components });
  };

  const [dropActive, setDropActive] = React.useState(false);

  // Container styles
  const containerStyle: React.CSSProperties = {
    border: editMode ? (dropActive ? '2px dashed var(--cs-accent)' : isSelected ? '1.5px solid var(--cs-accent)' : '1px solid var(--apb-border)') : 'none',
    borderRadius: 'var(--apb-radius)',
    backgroundColor: editMode ? (dropActive ? 'var(--cs-accent-soft)' : 'var(--apb-surface)') : 'transparent',
    padding: editMode ? '16px' : '8px',
    marginBottom: editMode ? '16px' : '0',
    position: 'relative',
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    minHeight: editMode ? '48px' : 'auto',
    transition: editMode ? 'border-color 0.15s ease, background-color 0.15s ease' : 'none',
    ...(editMode ? {} : appearanceStyle(container.appearance))
  };

  return (
    <div
      className={`full-width-container ${isSelected ? 'selected' : ''} ${editMode ? 'edit-mode' : 'preview-mode'}`}
      // Editor only (context menu target); the viewer keeps the markup of 174.
      data-container-id={editMode ? container.id : undefined}
      data-appearance={container.appearance || undefined}
      style={containerStyle}
      onClick={handleContainerClick}
      onDragOver={e => {
        if (editMode) setDropActive(true);
        handleDragOver(e);
      }}
      onDragLeave={e => {
        if (e.currentTarget === e.target) setDropActive(false);
      }}
      onDrop={e => {
        setDropActive(false);
        handleDrop(e);
      }}
    >
      {/* Container Header (Edit Mode) — unified badge */}
      {editMode && (
        <div className="apb-container-badge">
          <Layout size={10} />
          <span>{t('editor.fullWidthTagCount', { defaultValue: 'Full width ({{n}} components)', n: container.components.length })}</span>
          <button
            onClick={e => {
              e.stopPropagation();
              if (onContainerSettings) {
                onContainerSettings(container);
              }
            }}
            title={t('editor.containerProperties', { defaultValue: 'Container properties' })}
          >
            <Settings size={10} />
          </button>
          {onCloneContainer && (
            <button
              onClick={e => {
                e.stopPropagation();
                onCloneContainer(container.id);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
                padding: '0',
                marginLeft: '4px'
              }}
              title={t('editor.duplicateContainer', { defaultValue: 'Duplicate container' })}
            >
              <Copy size={10} />
            </button>
          )}
          {onDeleteContainer && (
            <button
              onClick={e => {
                e.stopPropagation();
                onDeleteContainer(container.id);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
                padding: '0',
                marginLeft: '4px'
              }}
            >
              <X size={10} />
            </button>
          )}
        </div>
      )}

      {/* Components */}
      {container.components.map(component => {
        const module = getComponentModule(component.type);
        if (!module) return null;

        // Per-component visibility (viewer): roles/groups as in the absolute grid
        if (
          !editMode &&
          (!isVisibleForRoles(component.properties?.visibleRoles, getCurrentUserRoles()) ||
            !isVisibleForGroups(component.properties?.visibleGroups, getCurrentUserGroups()))
        ) {
          return null;
        }

        const isSelected = selectedComponentIds.includes(component.id) || selectedComponentId === component.id;

        return (
          <FullWidthComponent
            key={component.id}
            component={component}
            module={module}
            isSelected={isSelected}
            editMode={editMode}
            onComponentSelect={onComponentSelect}
            onComponentSettingsClick={onComponentSettingsClick}
            onDeleteComponent={onDeleteComponent}
            onCloneComponent={onCloneComponent}
            containerId={container.id}
            onMove={onUpdateContainer ? moveByKeyboard : undefined}
            resizeHeight={
              onUpdateComponent || onUpdateContainer
                ? height => {
                    if (selectedComponentIds.length > 1 && selectedComponentIds.includes(component.id) && onUpdateContainer) {
                      const batchIds = new Set(selectedComponentIds);
                      onUpdateContainer(container.id, {
                        components: container.components.map(item => (batchIds.has(item.id) ? { ...item, flowHeight: height, gridHeight: undefined } : item))
                      });
                    } else if (onUpdateComponent) {
                      onUpdateComponent(component.id, container.id, { flowHeight: height });
                    }
                  }
                : undefined
            }
          />
        );
      })}

      {/* Empty Container State (Edit Mode) */}
      {editMode && container.components.length === 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '150px',
            color: 'var(--apb-muted)',
            border: '2px dashed var(--apb-border)',
            borderRadius: 'var(--apb-radius)',
            backgroundColor: 'var(--apb-surface-sunken)'
          }}
        >
          <Layout size={48} style={{ marginBottom: '16px', opacity: 0.5 }} />
          <p style={{ fontSize: '14px', textAlign: 'center' }}>
            {t('editor.dragComponentsHere', { defaultValue: 'Drag components here' })}
            <br />
            <small>{t('editor.stretchedFullWidth', { defaultValue: 'Components are stretched to the full width' })}</small>
          </p>
        </div>
      )}

      {editMode && <AddTileSlot containerId={container.id} />}
    </div>
  );
};

// Individual component wrapper for full-width layout
interface FullWidthComponentProps {
  component: ContainerComponent;
  module: any;
  isSelected: boolean;
  editMode: boolean;
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  containerId: string;
  onMove?: (id: string, delta: -1 | 1) => void;
  resizeHeight?: (height: number) => void;
}

const FullWidthComponent: React.FC<FullWidthComponentProps> = ({
  component,
  module,
  isSelected,
  editMode,
  onComponentSelect,
  onComponentSettingsClick,
  onDeleteComponent,
  onCloneComponent,
  containerId,
  onMove,
  resizeHeight
}) => {
  const { t } = useTranslation();
  const sizing = useFlowSizing(
    component,
    editMode && isSelected,
    resizeHeight
      ? change => {
          if (change.height !== undefined) resizeHeight(change.height);
        }
      : undefined
  );
  const componentStyle: React.CSSProperties = {
    position: 'relative',
    display: editMode ? 'flex' : undefined,
    flexDirection: editMode ? 'column' : undefined,
    width: '100%',
    minHeight: editMode ? '48px' : 'auto',
    // edit mode: the tile as it looks, its bounds a quiet dashed line (the tools come on hover/focus)
    border: editMode ? '1px dashed var(--apb-border)' : 'none',
    outline: editMode && isSelected ? '2px solid var(--apb-primary)' : undefined,
    borderRadius: editMode ? '6px' : '0',
    // edit mode: the "+" on the lower edge reaches into the gap below
    overflow: editMode ? 'visible' : 'hidden',
    backgroundColor: 'transparent',
    transition: 'all 0.2s ease',
    boxShadow: 'none'
  };

  return (
    <div
      {...tileAttributes(editMode, isSelected)}
      data-component-id={component.id}
      data-full-width-item={component.id}
      data-component-type={component.type}
      data-hide-compact={component.properties?.hideWhenCompact ? 'true' : undefined}
      data-show-compact={component.properties?.showWhenCompact ? 'true' : undefined}
      data-selected={isSelected ? 'true' : undefined}
      draggable={editMode && !!onMove}
      onDragStart={event => {
        if (!editMode || !onMove || isInteractiveDragTarget(event.target)) return;
        event.stopPropagation();
        beginLayoutDrag(event.dataTransfer, containerId, component.id);
      }}
      style={componentStyle}
      onClick={e => {
        e.stopPropagation();
        const append = e.metaKey || e.ctrlKey || e.shiftKey;
        const toggle = e.metaKey || e.ctrlKey;
        onComponentSelect(component, containerId, { append, toggle });
      }}
    >
      <TileTools
        component={component}
        containerId={containerId}
        module={module}
        editMode={editMode}
        onSettings={() => onComponentSettingsClick(component, containerId)}
        note={<span>({t('editor.fullWidthTag', { defaultValue: 'Full width' })})</span>}
        dragHandle={
          onMove && (
            <button
              type="button"
              draggable
              className="apb-tile-strip__drag"
              aria-label={t('editor.moveLayoutItem', { defaultValue: 'Move {{name}} (Alt+Up/Down)', name: module.label })}
              title={t('editor.moveLayoutItem', { defaultValue: 'Move {{name}} (Alt+Up/Down)', name: module.label })}
              onClick={event => event.stopPropagation()}
              onDragStart={event => {
                event.stopPropagation();
                beginLayoutDrag(event.dataTransfer, containerId, component.id);
              }}
              onKeyDown={event => {
                if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
                  event.preventDefault();
                  event.stopPropagation();
                  onMove(component.id, event.key === 'ArrowUp' ? -1 : 1);
                }
              }}
            >
              <GripVertical size={12} />
            </button>
          )
        }
      />
      <TileCondition component={component} editMode={editMode} />

      {/* Component Content */}
      <FlowHeightProvider value={sizing.context}>
        <div
          ref={sizing.contentRef}
          data-flow-height={sizing.height === undefined ? 'auto' : 'fixed'}
          style={{
            height: sizing.height ?? (editMode ? undefined : '100%'),
            boxSizing: 'border-box',
            minHeight: 0,
            padding: '4px',
            overflow: 'auto'
          }}
        >
          <BoundRender
            module={module}
            rprops={{
              component: component,
              editMode,
              containerId,
              onClick: () => onComponentSelect(component, containerId),
              onOpenSettings: () => onComponentSettingsClick(component, containerId),
              onCopyComponent: onCloneComponent ? (comp, destinationContainerId) => onCloneComponent(comp.id, destinationContainerId) : undefined,
              onDeleteComponent: onDeleteComponent ? (componentIdParam, containerIdParam) => onDeleteComponent(componentIdParam, containerIdParam) : undefined
            }}
          />
        </div>
      </FlowHeightProvider>
      {sizing.grip}
    </div>
  );
};
