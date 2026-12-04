import React from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical } from 'lucide-react';
import { ContainerComponent } from '../../types';
import { BoundRender } from './BoundRender';
import { beginLayoutDrag, isInteractiveDragTarget } from './layoutEditing';
import type { FlowSizeChange, FlowWidthSizing } from './CornerResizeHandle';
import { FlowHeightProvider, useFlowSizing } from './flowSizing';
import { TileCondition, TileTools, tileAttributes } from '../tiles/TileTools';

interface ColumnItemProps {
  gridStyle?: React.CSSProperties;
  fillRow?: boolean;
  component: ContainerComponent;
  module: any;
  containerId: string;
  isSelected: boolean;
  editMode: boolean;
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string, sectionTab?: string) => void;
  resizeWidth?: FlowWidthSizing;
  resizeSize?: (change: FlowSizeChange) => void;
}

/** One tile of the columns container: drag source, selection target and the widget itself. */
export const ColumnItem: React.FC<ColumnItemProps> = ({
  gridStyle,
  fillRow = false,
  component,
  module,
  containerId,
  isSelected,
  editMode,
  onComponentSelect,
  onComponentSettingsClick,
  onDeleteComponent,
  onCloneComponent,
  resizeWidth,
  resizeSize
}) => {
  const { t } = useTranslation();

  // Without a height the tile grows with its content, which is the normal case in the columns container.
  const sizing = useFlowSizing(component, editMode && isSelected, resizeSize, resizeWidth);
  const height = sizing.height === undefined && component.gridHeight ? `${component.gridHeight}px` : undefined;

  return (
    <div
      {...tileAttributes(editMode, isSelected)}
      data-column-item={component.id}
      data-component-id={component.id}
      data-component-type={component.type}
      data-hide-compact={component.properties?.hideWhenCompact ? 'true' : undefined}
      data-show-compact={component.properties?.showWhenCompact ? 'true' : undefined}
      data-selected={isSelected ? 'true' : undefined}
      draggable={editMode}
      onDragStart={(event) => {
        if (!editMode || isInteractiveDragTarget(event.target)) return;
        event.stopPropagation();
        beginLayoutDrag(event.dataTransfer, containerId, component.id);
      }}
      onClick={(event) => {
        event.stopPropagation();
        const append = event.metaKey || event.ctrlKey || event.shiftKey;
        const toggle = event.metaKey || event.ctrlKey;
        onComponentSelect(component, containerId, { append, toggle });
      }}
      style={{
        ...gridStyle,
        width: '100%',
        flex: fillRow ? 1 : undefined,
        display: editMode || fillRow ? 'flex' : undefined,
        flexDirection: editMode || fillRow ? 'column' : undefined,
        minWidth: 0,
        position: 'relative',
        height: height,
        minHeight: editMode ? 48 : undefined,
        // edit mode: the tile as it looks, its bounds a quiet dashed line (the tools come on hover/focus)
        border: editMode ? '1px dashed var(--apb-border)' : 'none',
        outline: editMode && isSelected ? '1.5px solid var(--cs-accent)' : undefined,
        borderRadius: editMode ? 'var(--apb-radius)' : '0',
        // edit mode: the "+" on the lower edge reaches into the gap below
        overflow: editMode ? 'visible' : 'hidden',
        backgroundColor: 'transparent',
        boxShadow: 'none',
        // Editor: only the border animates (no layout jump while dragging); the viewer keeps 174's value.
        transition: editMode ? 'border-color 0.15s ease' : 'all 0.2s ease'
      }}
    >
      <TileTools component={component} containerId={containerId} module={module} editMode={editMode}
        onSettings={() => onComponentSettingsClick(component, containerId)}
        dragHandle={<button type="button" draggable className="apb-tile-strip__drag"
          aria-label={t('editor.dragLayoutItem', {defaultValue:'Drag {{name}}',name:module.label})}
          title={t('editor.dragLayoutItem', {defaultValue:'Drag {{name}}',name:module.label})}
          onClick={event=>event.stopPropagation()}
          onDragStart={event=>{event.stopPropagation();beginLayoutDrag(event.dataTransfer,containerId,component.id);}}><GripVertical size={12}/></button>} />
      <TileCondition component={component} editMode={editMode} />

      <FlowHeightProvider value={sizing.context}><div ref={sizing.contentRef} data-flow-height={sizing.height === undefined ? 'auto' : 'fixed'} style={{
        height: sizing.height ?? (editMode ? undefined : '100%'),
        boxSizing: 'border-box',
        flex: sizing.height === undefined && (editMode || fillRow) ? 1 : undefined,
        minHeight: 0,
        padding: '0',
        overflow: 'auto'
      }}>
        <BoundRender module={module} rprops={{
          component,
          editMode,
          containerId,
          onClick: () => onComponentSelect(component, containerId),
          onOpenSettings: () => onComponentSettingsClick(component, containerId),
          onCopyComponent: onCloneComponent
            ? (comp: ContainerComponent, destinationContainerId: string) => onCloneComponent(comp.id, destinationContainerId)
            : undefined,
          onDeleteComponent: onDeleteComponent
            ? (componentIdParam: string, containerIdParam: string) => onDeleteComponent(componentIdParam, containerIdParam)
            : undefined
        }} />
      </div></FlowHeightProvider>
      {sizing.grip}
    </div>
  );
};
