import React from 'react';
import { GridTileToolbar } from './GridTileToolbar';
import { TileTools } from '../../tiles/TileTools';
import type { ContainerComponent } from '../../../types';
import type { ComponentModule } from '../../../modules/registry';

interface AbsoluteGridTileProps {
  component: ContainerComponent;
  module: ComponentModule;
  containerId: string;
  editMode: boolean;
  isSelected: boolean;
  isDragging: boolean;
  size: { gridWidth: number; gridHeight: number };
  onSetSize: (componentId: string) => void;
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
}

/** One tile on the absolute grid: frame, editor toolbar (or view tools) and the rendered component. */
export const AbsoluteGridTile: React.FC<AbsoluteGridTileProps> = ({
  component,
  module,
  containerId,
  editMode,
  isSelected,
  isDragging,
  size,
  onSetSize,
  onComponentSelect,
  onComponentSettingsClick,
  onCloneComponent,
  onDeleteComponent
}) => (
  <div
    data-component-id={component.id}
    data-component-type={component.type}
    data-tile-edit={editMode ? 'true' : undefined}
    tabIndex={editMode ? 0 : undefined}
    className={`grid-item apb-tile ${editMode ? 'grid-item--edit' : ''} ${isSelected ? 'grid-item--selected' : ''} ${isDragging ? 'grid-item--dragging' : ''}`}
    style={{
      position: 'relative',
      height: '100%',
      borderRadius: editMode ? '8px' : '4px',
      border: editMode
        ? (isSelected ? '2px solid #10b981' : '1px solid var(--apb-border)')
        : '1px solid transparent',
      backgroundColor: editMode ? 'var(--apb-surface)' : 'transparent',
      boxShadow: editMode
        ? (isSelected
          ? '0 14px 24px rgba(16, 185, 129, 0.25)'
          : '0 6px 18px rgba(15, 23, 42, 0.1)')
        : 'none',
      overflow: editMode ? 'visible' : 'hidden',
      transition: 'box-shadow 0.2s ease, border-color 0.2s ease, transform 0.2s ease',
      transform: isDragging ? 'scale(1.02)' : 'none'
    }}
    onClick={(event) => {
      event.stopPropagation();
      // Only select, don't open the properties panel.
      const append = event.metaKey || event.ctrlKey || event.shiftKey;
      const toggle = event.metaKey || event.ctrlKey;
      onComponentSelect(component, containerId, { append, toggle });
    }}
  >
    {editMode && (
      <GridTileToolbar
        component={component}
        module={module}
        containerId={containerId}
        isSelected={isSelected}
        size={size}
        onSetSize={onSetSize}
        onComponentSettingsClick={onComponentSettingsClick}
        onCloneComponent={onCloneComponent}
        onDeleteComponent={onDeleteComponent}
      />
    )}
    {!editMode && <TileTools component={component} containerId={containerId} module={module} editMode={false} onSettings={() => {}} />}

    <div
      style={{
        width: '100%',
        height: '100%',
        padding: editMode ? '6px' : '0',
        overflow: 'auto'
      }}
    >
      {module.render({
        component,
        editMode,
        containerId,
        onClick: () => onComponentSelect(component, containerId),
        onOpenSettings: () => onComponentSettingsClick(component, containerId),
        onCopyComponent: onCloneComponent
          ? (comp, destinationContainerId) => onCloneComponent(comp.id, destinationContainerId)
          : undefined,
        onDeleteComponent: onDeleteComponent
          ? (componentIdParam, containerIdParam) => onDeleteComponent(componentIdParam, containerIdParam)
          : undefined
      })}
    </div>
  </div>
);
