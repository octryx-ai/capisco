import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../types';
import { getComponentModule } from '../modules/registry';
import { useAppBuilderStore } from '../store';
import { resolveBindingString, useBindingContext } from '../utils/binding';
import { getCurrentUserGroups, getCurrentUserRoles, isVisibleForGroups, isVisibleForRoles } from '../utils/textResolve';
import { appearanceStyle } from '../utils/containerAppearance';
import { PageIdentityContext } from '../hooks/PageIdentityContext';
import { isShown } from '../components/canvas/ConditionalContainer';
import { scrollParentOf } from '../components/canvas/sectionScroll';
import { AddTileSlot } from '../components/tiles/AddTileSlot';
import { ConditionalSlot } from '../components/tiles/ConditionalSlot';
import { arrange, growItem, nudgeItem } from './layout';
import { bottomOf, readingOrder, withItems, type FreeGridConfig, type GridItem } from './model';
import { memberItems, type Slot } from './slots';
import { commitSession, previewItems, sectionGrid } from './preview';
import { getSession, setSession, useDragSession, type DragSession } from './dragSession';
import { useSectionCollapsed } from './sections';
import { SectionHeader } from './SectionHeader';
import './freegrid.css';
import { FreeGridTile } from './FreeGridTile';
import type { TileActions } from './FreeGridTile';

/** Below this width the view stacks the tiles in reading order (one column). */
export const STACK_BELOW = 640;
/** Pixels the pointer has to travel before a press on the grip becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Shift + up/down resize and (without "fill up") up/down move by about this many pixels. */
const KEY_STEP_PX = 20;
/** Room below the last tile in edit mode, to drop a tile there. */
const EDIT_ROOM_PX = 30;
/** Height of an empty section in edit mode. */
const EMPTY_EDIT_PX = 96;
type Arrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

interface Props {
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
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  editMode: boolean;
  onExternalDrop?: (event: React.DragEvent, containerId: string) => void;
}

const useWidth = (element: HTMLElement | null) => {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const measured = entries[0]?.contentRect.width;
      if (measured) setWidth(previous => (previous !== null && Math.abs(previous - measured) < 0.5 ? previous : measured));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return width;
};

/** The section under the pointer while a tile is dragged, and the cell there. */
const hitTest = (x: number, y: number, grab: { dx: number; dy: number }, w: number): Pick<DragSession, 'targetId' | 'cell' | 'toEnd'> => {
  const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
  for (const element of stack) {
    const header = (element as HTMLElement).closest?.('[data-free-grid-header]') as HTMLElement | null;
    if (header) return { targetId: header.getAttribute('data-free-grid-header'), cell: null, toEnd: true };
    const grid = (element as HTMLElement).closest?.('[data-free-grid]') as HTMLElement | null;
    if (grid) {
      const columns = Number(grid.dataset.columns) || 24;
      const rowHeight = Number(grid.dataset.rowHeight) || 10;
      const rect = grid.getBoundingClientRect();
      const colWidth = rect.width / columns;
      const width = Math.min(columns, w);
      const cx = colWidth > 0 ? Math.round((x - grab.dx - rect.left) / colWidth) : 0;
      const cy = Math.round((y - grab.dy - rect.top) / rowHeight);
      return { targetId: grid.dataset.freeGrid || null, cell: { x: Math.min(columns - width, Math.max(0, cx)), y: Math.max(0, cy) }, toEnd: false };
    }
  }
  return { targetId: null, cell: null, toEnd: false };
};

/**
 * A free-grid section (see model.ts): tiles snap to columns and rows, are dragged at their grip (also into another
 * section), resized at the lower right corner or with the arrow keys, and neighbours make room. Titled sections fold,
 * narrow screens stack the tiles in reading order, and tiles sharing one place form a ConditionalSlot.
 */
export const FreeGridContainer: React.FC<Props> = ({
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
  selectedComponentId,
  selectedComponentIds,
  editMode,
  onExternalDrop
}) => {
  const { t } = useTranslation();
  const pageId = useContext(PageIdentityContext);
  const bindings = useBindingContext();
  const session = useDragSession();
  const { collapsed, toggle, titled } = useSectionCollapsed(pageId, container);
  const section = useMemo(() => sectionGrid(container), [container]);
  const { grid } = section;
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const gridEl = useRef<HTMLDivElement | null>(null);
  const width = useWidth(root);
  const stacked = !editMode && width !== null && width < STACK_BELOW;
  const [announcement, setAnnouncement] = useState('');

  // the view shows what the viewer may see and what its condition lets through; with "fill up" the gaps close
  const shows = useCallback(
    (c: ContainerComponent) => {
      if (editMode) return true;
      if (!isVisibleForRoles(c.properties?.visibleRoles, getCurrentUserRoles()) || !isVisibleForGroups(c.properties?.visibleGroups, getCurrentUserGroups()))
        return false;
      const when = c.properties?.visibleWhen;
      return !(typeof when === 'string' && when.trim() !== '' && !isShown(when.includes('{{') ? resolveBindingString(when, bindings) : when));
    },
    [editMode, bindings]
  );
  const slots: Slot[] = useMemo(
    () => (editMode ? section.slots : section.slots.map(slot => ({ ...slot, members: slot.members.filter(shows) })).filter(slot => slot.members.length > 0)),
    [editMode, section.slots, shows]
  );
  const restingItems = useMemo(
    () =>
      !editMode && section.options.fillUp
        ? arrange(
            slots.map(s => s.item),
            section.options
          )
        : slots.map(s => s.item),
    [editMode, slots, section.options]
  );

  const source = session && editMode ? useAppBuilderStore.getState().containers.find(c => c.id === session.sourceId) : undefined;
  const preview = session && editMode ? previewItems(container, session, source) : null;
  const shownItems = preview ?? restingItems;
  const cellOf = useMemo(() => new Map(shownItems.map(i => [i.id, i])), [shownItems]);
  const draggingHere = !!session && session.kind === 'move' && session.sourceId === container.id;
  const isTarget = !!session && session.kind === 'move' && session.targetId === container.id;
  const foreignSlot = isTarget && !draggingHere ? cellOf.get(session!.slotId) : undefined;

  const commitItems = useCallback(
    (next: GridItem[], announce?: GridItem) => {
      const components = withItems(container.components, memberItems(section.slots, next), grid);
      if (components.every((c, i) => c === container.components[i])) return;
      onUpdateContainer?.(container.id, { components });
      if (announce)
        setAnnouncement(
          t('freeGrid.position', {
            defaultValue: 'Column {{x}}, width {{w}} of {{columns}} columns, height {{h}} px',
            x: announce.x + 1,
            w: announce.w,
            columns: grid.columns,
            h: announce.h * grid.rowHeight
          })
        );
    },
    [container.components, container.id, section.slots, grid, onUpdateContainer, t]
  );

  /** Arrow keys on the focused tile: move; with Shift: resize. */
  const onTileKey = useCallback(
    (event: React.KeyboardEvent, slot: Slot) => {
      if (!editMode || event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey || !ARROWS.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const step = Math.max(1, Math.round(KEY_STEP_PX / grid.rowHeight));
      const next = event.shiftKey
        ? growItem(section.items, slot.id, event.key as Arrow, step, section.options)
        : nudgeItem(section.items, slot.id, event.key as Arrow, step, section.options);
      commitItems(
        next,
        next.find(i => i.id === slot.id)
      );
    },
    [editMode, grid.rowHeight, section.items, section.options, commitItems]
  );

  /** Pointer down on a tile's grip (move) or its corner (resize). */
  const begin = useCallback(
    (event: React.PointerEvent, slot: Slot, kind: DragSession['kind']) => {
      if (!editMode || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const cell = (event.currentTarget as HTMLElement).closest('.apb-fg-cell') as HTMLElement | null;
      const cellRect = cell?.getBoundingClientRect();
      const grab = { dx: event.clientX - (cellRect?.left ?? event.clientX), dy: event.clientY - (cellRect?.top ?? event.clientY) };
      const start = { x: event.clientX, y: event.clientY };
      const base: DragSession = {
        kind,
        sourceId: container.id,
        slotId: slot.id,
        memberIds: slot.members.map(m => m.id),
        w: slot.item.w,
        h: slot.item.h,
        start,
        pointer: start,
        targetId: container.id,
        cell: { x: slot.item.x, y: slot.item.y },
        toEnd: false
      };
      const scroller = scrollParentOf(gridEl.current);
      let active = false;
      const update = (x: number, y: number) => {
        if (kind === 'resize') {
          const colWidth = (gridEl.current?.getBoundingClientRect().width || 0) / grid.columns;
          const w = colWidth > 0 ? slot.item.w + Math.round((x - start.x) / colWidth) : slot.item.w;
          const h = slot.item.h + Math.round((y - start.y) / grid.rowHeight);
          setSession({ ...base, pointer: { x, y }, w: Math.min(grid.columns - slot.item.x, Math.max(1, w)), h: Math.max(section.options.minRows ?? 1, h) });
        } else {
          setSession({ ...base, pointer: { x, y }, ...hitTest(x, y, grab, slot.item.w) });
        }
      };
      const onMove = (e: PointerEvent) => {
        if (!active && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
        active = true;
        e.preventDefault();
        // near the upper or lower edge of the scrolling page: scroll along
        if (scroller) {
          const box = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
          if (e.clientY < box.top + 48) scroller.scrollTop -= 16;
          else if (e.clientY > box.bottom - 48) scroller.scrollTop += 16;
        }
        update(e.clientX, e.clientY);
      };
      const stop = (commit: boolean) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('keydown', onKey, true);
        const ended = getSession();
        setSession(null);
        if (!commit || !active || !ended) return;
        const store = useAppBuilderStore.getState();
        const next = commitSession(store.containers, ended);
        if (next) store.setContainers(next, { pushToHistory: true, syncSelection: true });
        // the tile keeps the focus where it landed
        requestAnimationFrame(() => (document.querySelector(`[data-component-id="${CSS.escape(slot.id)}"]`) as HTMLElement | null)?.focus?.());
      };
      const onUp = () => stop(true);
      const onCancel = () => stop(false);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stop(false);
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey, true);
    },
    [editMode, container.id, grid.columns, grid.rowHeight, section.options.minRows]
  );

  const title = useCallback((sectionTitle: string | undefined) => onUpdateContainer?.(container.id, { sectionTitle }), [container.id, onUpdateContainer]);

  const rows = Math.max(bottomOf(shownItems), foreignSlot ? foreignSlot.y + foreignSlot.h : 0);
  // edit: room below the last tile to drop one there; an empty section is a drop area of its own
  const height = Math.max(rows * grid.rowHeight + (editMode ? EDIT_ROOM_PX : 0), editMode && rows === 0 ? EMPTY_EDIT_PX : 0);
  const tileCount = container.components.length;

  // Tiles do not re-render while a tile is dragged (charts are expensive): they get stable handlers that read the
  // latest state, and are memoised on what they show.
  const latest = useRef({ onTileKey, begin, onComponentSelect, onComponentSettingsClick, containerId: container.id });
  latest.current = { onTileKey, begin, onComponentSelect, onComponentSettingsClick, containerId: container.id };
  const actions = useMemo<TileActions>(
    () => ({
      select: (component, options) => latest.current.onComponentSelect(component, latest.current.containerId, options),
      settings: component => latest.current.onComponentSettingsClick(component, latest.current.containerId),
      key: (event, slot) => latest.current.onTileKey(event, slot),
      grip: (event, slot) => latest.current.begin(event, slot, 'move'),
      corner: (event, slot) => latest.current.begin(event, slot, 'resize')
    }),
    []
  );
  const renderTile = (component: ContainerComponent, slot: Slot) => {
    const module = getComponentModule(component.type);
    if (!module) return null;
    const selected = selectedComponentIds.includes(component.id) || selectedComponentId === component.id;
    return (
      <FreeGridTile
        key={component.id}
        component={component}
        module={module}
        containerId={container.id}
        editMode={editMode}
        selected={selected}
        slot={slot}
        actions={actions}
        onCloneComponent={onCloneComponent}
        onDeleteComponent={onDeleteComponent}
      />
    );
  };
  const renderSlot = (slot: Slot) =>
    editMode && slot.members.length > 1 ? (
      <ConditionalSlot members={slot.members} renderMember={member => renderTile(member, slot)} className="apb-fg-slot" />
    ) : (
      <>{slot.members.map(member => renderTile(member, slot))}</>
    );

  const cellStyle = (item: GridItem, cfg: FreeGridConfig): React.CSSProperties => ({
    left: `${(item.x / cfg.columns) * 100}%`,
    width: `${(item.w / cfg.columns) * 100}%`,
    top: item.y * cfg.rowHeight,
    height: item.h * cfg.rowHeight,
    padding: cfg.gap / 2
  });

  const body = stacked ? (
    <div className="apb-fg-stack" style={{ gap: grid.gap }}>
      {readingOrder(restingItems).map(item => {
        const slot = slots.find(s => s.id === item.id)!;
        return (
          <div key={slot.id} className="apb-fg-cell apb-fg-cell--stacked" style={{ height: item.h * grid.rowHeight - grid.gap }}>
            {renderSlot(slot)}
          </div>
        );
      })}
    </div>
  ) : (
    <div
      ref={gridEl}
      className="apb-fg-grid"
      data-free-grid={container.id}
      data-columns={grid.columns}
      data-row-height={grid.rowHeight}
      data-dragging={session && (draggingHere || isTarget || (session.kind === 'resize' && session.sourceId === container.id)) ? session.kind : undefined}
      style={{ height, margin: `0 -${grid.gap / 2}px`, ['--apb-fg-columns' as any]: grid.columns, ['--apb-fg-gap' as any]: `${grid.gap / 2}px` }}
    >
      {slots.map(slot => {
        const lifted = draggingHere && session!.slotId === slot.id;
        const resting = section.items.find(i => i.id === slot.id) ?? slot.item;
        const item = lifted ? resting : (cellOf.get(slot.id) ?? slot.item);
        const follow: React.CSSProperties = lifted
          ? {
              transform: `translate(${session!.pointer.x - session!.start.x}px, ${session!.pointer.y - session!.start.y}px)`,
              zIndex: 60,
              pointerEvents: 'none',
              transition: 'none'
            }
          : {};
        const resizing = session?.kind === 'resize' && session.slotId === slot.id && session.sourceId === container.id;
        return (
          <div
            key={slot.id}
            className="apb-fg-cell"
            data-slot-cell={slot.id}
            data-lifted={lifted ? 'true' : undefined}
            data-resizing={resizing ? 'true' : undefined}
            style={{ ...cellStyle(item, grid), ...follow }}
          >
            {renderSlot(slot)}
            {resizing && (
              <span className="apb-fg-size" aria-hidden="true">
                {t('freeGrid.size', { defaultValue: '{{w}} of {{columns}} columns · {{h}} px', w: item.w, columns: grid.columns, h: item.h * grid.rowHeight })}
              </span>
            )}
          </div>
        );
      })}
      {(draggingHere || isTarget) && session!.targetId === container.id && !session!.toEnd && cellOf.get(session!.slotId) && (
        <div className="apb-fg-cell apb-fg-placeholder" aria-hidden="true" style={cellStyle(cellOf.get(session!.slotId)!, grid)}>
          <div />
        </div>
      )}
      {editMode && tileCount === 0 && !isTarget && (
        <div className="apb-fg-empty">{t('freeGrid.empty', { defaultValue: 'Add a tile below or drag one here from another section' })}</div>
      )}
    </div>
  );

  return (
    <section
      ref={setRoot}
      className={`apb-fg${editMode ? ' apb-fg--edit' : ''}${isSelected && editMode ? ' apb-fg--selected' : ''}`}
      data-container-id={container.id}
      style={editMode ? undefined : appearanceStyle(container.appearance)}
      onClick={event => {
        event.stopPropagation();
        onContainerClick(container);
      }}
      onDragOver={event => {
        if (editMode) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={event => {
        if (!editMode || event.dataTransfer.getData('isNew') !== 'true') return;
        event.preventDefault();
        event.stopPropagation();
        onExternalDrop?.(event, container.id);
      }}
    >
      <SectionHeader
        container={container}
        editMode={editMode}
        collapsed={collapsed}
        titled={titled}
        onToggle={toggle}
        tileCount={tileCount}
        dropActive={!!session && session.kind === 'move' && session.targetId === container.id && session.toEnd}
        onRename={onUpdateContainer ? title : undefined}
        onStartCollapsed={onUpdateContainer ? value => onUpdateContainer(container.id, { sectionCollapsed: value || undefined }) : undefined}
        onSettings={onContainerSettings ? () => onContainerSettings(container) : undefined}
        onClone={onCloneContainer ? () => onCloneContainer(container.id) : undefined}
        onDelete={onDeleteContainer ? () => onDeleteContainer(container.id) : undefined}
      />
      {!collapsed && body}
      {editMode && !collapsed && <AddTileSlot containerId={container.id} />}
      {editMode && (
        <span className="apb-fg-sr" role="status" aria-live="polite">
          {announcement}
        </span>
      )}
    </section>
  );
};
