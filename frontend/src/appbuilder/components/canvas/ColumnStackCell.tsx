import React from 'react';
import { Container, ContainerComponent } from '../../types';
import { getComponentModule } from '../../modules/registry';
import { DetailPanel } from './DetailPanel';
import { permittedSpans, regionSplit, spanOptions } from './layoutEditing';
import { groupBySamePlace } from '../tiles/conditional';
import { ConditionalSlot } from '../tiles/ConditionalSlot';
import { ColumnItem } from './ColumnItem';
import type { ColumnStack } from './columnStacks';
import { resizeColumnTile } from './columnTileResize';
import { visibleToCurrentUser } from './columnTileVisibility';

/** Everything a stack cell shares with the other cells of its container. */
export interface ColumnStackCellContext {
  container: Container;
  columns: number;
  gap: number;
  stackGap: number;
  editMode: boolean;
  dropTarget: string | null;
  setDropTarget: React.Dispatch<React.SetStateAction<string | null>>;
  onColumnDrop: (event: React.DragEvent, column: number, spanWidth: number, section?: string) => void;
  contextTop: number;
  scrollerPadTop: number;
  scrollerHeight: number | null;
  gridElement: (gridKey: string) => HTMLDivElement | undefined;
  isHiddenByBinding: (component: ContainerComponent) => boolean;
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onUpdateContainer?: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
}

interface ColumnStackCellProps extends ColumnStackCellContext {
  stack: ColumnStack;
  gridKey: string;
  section?: string;
}

const isDisclosed = (component: ContainerComponent) => component.properties?.disclosureGroup && component.properties?.collapsible;

/** One stack of the columns grid: a drop target holding its tiles (and, in the viewer, their detail panel). */
export const ColumnStackCell: React.FC<ColumnStackCellProps> = ({ stack, gridKey, section, ...shared }) => {
  const {
    container,
    columns,
    gap,
    stackGap,
    editMode,
    dropTarget,
    setDropTarget,
    onColumnDrop,
    contextTop,
    scrollerPadTop,
    scrollerHeight,
    gridElement,
    isHiddenByBinding,
    selectedComponentId,
    selectedComponentIds,
    onComponentSelect,
    onComponentSettingsClick,
    onDeleteComponent,
    onCloneComponent,
    onUpdateContainer,
    onUpdateComponent
  } = shared;
  const { start, spanWidth, tiles, row, rowSpan, regional, innerStart = start, innerColumns = spanWidth } = stack;
  const stackTargetKey = `${gridKey}:${start}:${row ?? 'stack'}:${tiles[0]?.id || ''}`;

  const shownTiles = tiles.filter(component => editMode || !isDisclosed(component));
  const regionCell = (component: ContainerComponent): React.CSSProperties => ({
    gridColumn: `${Math.max(0, (component.column ?? innerStart) - innerStart) + 1} / span ${Math.min(component.columnSpan ?? innerColumns, innerColumns)}`,
    gridRow:
      component.columnRow === undefined || (editMode && isDisclosed(component))
        ? undefined
        : `${Math.max(0, component.columnRow) + 1} / span ${Math.max(1, component.columnRowSpan ?? 1)}`
  });
  // Editor: tiles on the same cell (alternatives by visibleWhen) are one slot showing one at a time. Regions group here; rows were grouped by
  // buildColumnStacks.
  const sameCell = editMode && !regional && container.columnFlow === 'rows' && columns > 1 && shownTiles.length > 1;
  const groups =
    editMode && regional
      ? groupBySamePlace(shownTiles, c =>
          c.columnRow === undefined || isDisclosed(c)
            ? null
            : `${c.column ?? innerStart}:${c.columnSpan ?? innerColumns}:${c.columnRow}:${c.columnRowSpan ?? 1}`
        )
      : sameCell
        ? [shownTiles]
        : shownTiles.map(c => [c]);

  const widthSizing = (component: ContainerComponent) => {
    if (
      editMode &&
      regional &&
      innerStart === 0 &&
      (component.column ?? 0) === 0 &&
      (component.columnSpan ?? innerColumns) >= innerColumns &&
      columns > 2 &&
      onUpdateContainer
    ) {
      return {
        value: regionSplit(container, columns),
        options: () => {
          const grid = gridElement(gridKey);
          return grid ? spanOptions(grid, 0, columns - 1, columns, gap) : [];
        }
      };
    }
    if (editMode && !regional && columns - start > 1 && onUpdateComponent) {
      return {
        value: spanWidth,
        options: () => {
          const grid = gridElement(gridKey);
          return grid ? permittedSpans(spanOptions(grid, start, columns, columns, gap), component) : [];
        }
      };
    }
    return undefined;
  };

  const item = (component: ContainerComponent, inGroup: boolean) => {
    const module = getComponentModule(component.type);
    if (!module) return null;
    if (!editMode && (!visibleToCurrentUser(component) || isHiddenByBinding(component))) return null;
    const isSelected = selectedComponentIds.includes(component.id) || selectedComponentId === component.id;
    return (
      <ColumnItem
        key={component.id}
        gridStyle={regional && !inGroup ? regionCell(component) : undefined}
        fillRow={container.columnFlow === 'rows' && !regional}
        component={component}
        module={module}
        containerId={container.id}
        isSelected={isSelected}
        editMode={editMode}
        onComponentSelect={onComponentSelect}
        onComponentSettingsClick={onComponentSettingsClick}
        onDeleteComponent={onDeleteComponent}
        onCloneComponent={onCloneComponent}
        resizeWidth={widthSizing(component)}
        resizeSize={
          onUpdateComponent || onUpdateContainer
            ? change =>
                resizeColumnTile({
                  container,
                  component,
                  change,
                  regional: !!regional,
                  start,
                  spanWidth,
                  columns,
                  selectedComponentIds,
                  onUpdateContainer,
                  onUpdateComponent
                })
            : undefined
        }
      />
    );
  };

  const disclosed = tiles.filter(isDisclosed);
  return (
    <div
      data-column-region={regional ? (innerStart === 0 ? 'primary' : 'context') : undefined}
      onDragOver={event => {
        if (!editMode) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropTarget(stackTargetKey);
      }}
      onDragLeave={() => setDropTarget(current => (current === stackTargetKey ? null : current))}
      onDrop={event => onColumnDrop(event, start, spanWidth, section)}
      style={{
        gridColumn: `${start + 1} / span ${spanWidth}`,
        gridRow: row === undefined ? undefined : `${row + 1} / span ${rowSpan}`,
        display: regional ? 'grid' : 'flex',
        gridTemplateColumns: regional ? `repeat(${innerColumns}, minmax(0,1fr))` : undefined,
        position: editMode && regional ? 'relative' : undefined,
        alignItems: regional ? 'start' : 'stretch',
        flexDirection: 'column',
        gap: `${editMode ? gap : stackGap}px`,
        // an empty column needs room to drop into; a column with tiles is as high as its tiles (as in the view)
        minHeight: editMode && tiles.length === 0 ? '120px' : undefined,
        borderRadius: 'var(--apb-radius)',
        outline: editMode && dropTarget === stackTargetKey ? '2px dashed var(--cs-accent)' : 'none',
        outlineOffset: '2px',
        // The context column stays in view while its section scrolls (container.stickyContext).
        ...(!editMode && regional && innerStart !== 0 && container.stickyContext
          ? ({
              position: 'sticky',
              top: contextTop - scrollerPadTop,
              alignSelf: 'start',
              zIndex: 2,
              maxHeight: scrollerHeight ? `${Math.max(160, scrollerHeight - contextTop - 12)}px` : undefined,
              overflowY: 'auto'
            } as React.CSSProperties)
          : {})
      }}
    >
      {groups.map(group =>
        group.length === 1 ? (
          item(group[0], false)
        ) : (
          <ConditionalSlot
            key={`siblings-${group[0].id}`}
            members={group}
            className="apb-tile-siblings"
            style={regional ? regionCell(group[0]) : undefined}
            attributes={{ 'data-same-place': group.map(c => c.id).join(' ') }}
            renderMember={c => item(c, true)}
          />
        )
      )}

      {!editMode && disclosed.length > 0 && (
        <DetailPanel
          title={container.disclosureTitle}
          tiles={disclosed.filter(visibleToCurrentUser)}
          style={regional ? { gridColumn: `1 / span ${innerColumns}`, gridRow: `${Math.min(...disclosed.map(c => c.columnRow ?? 0)) + 1}` } : undefined}
          renderTile={component => {
            const module = getComponentModule(component.type);
            return module ? (
              <ColumnItem
                component={component}
                module={module}
                containerId={container.id}
                isSelected={false}
                editMode={false}
                onComponentSelect={onComponentSelect}
                onComponentSettingsClick={onComponentSettingsClick}
              />
            ) : null;
          }}
        />
      )}
    </div>
  );
};
