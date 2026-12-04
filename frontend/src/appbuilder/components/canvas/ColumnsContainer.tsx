import './EditorChrome.css';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { appearanceStyle, columnTracks } from '../../utils/containerAppearance';
import { useBindingContext } from '../../utils/binding';
import { Columns } from 'lucide-react';
import { resolveI18n } from '../../utils/textResolve';
import { leadingComponents, sectionComponents } from './sectionTabs';
import './sections.css';
import { Container, ContainerComponent } from '../../types';
import { draggedLayoutItem, moveColumnItem } from './layoutEditing';
import { AddTileSlot } from '../tiles/AddTileSlot';
import { buildColumnStacks, ColumnStack, DEFAULT_GAP, DEFAULT_MIN_WIDTH, stackGapOf, targetColumnCount } from './columnStacks';
import { hiddenByBinding, visibleToCurrentUser } from './columnTileVisibility';
import { useColumnsSectionTabs } from './useColumnsSectionTabs';
import { useStickyContextHeight } from './useStickyContextHeight';
import { useResponsiveColumnCount } from './useResponsiveColumnCount';
import { ColumnStackCell, ColumnStackCellContext } from './ColumnStackCell';
import { ColumnsSectionTabBar } from './ColumnsSectionTabBar';
import { ColumnsContainerBadge } from './ColumnsContainerBadge';

/**
 * Container with N equally wide columns, for detail areas with many similar tiles where free-grid rounding would open uneven gaps.
 * There is no x coordinate: tiles stack within equal `1fr` columns, which move one below the other when space gets tight.
 */

interface ColumnsContainerProps {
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
  onExternalDrop?: (event: React.DragEvent, containerId: string, sectionTab?: string) => void;
}

export const ColumnsContainer: React.FC<ColumnsContainerProps> = ({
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
  const bindingContext = useBindingContext();
  const isHiddenByBinding = (component: ContainerComponent) => hiddenByBinding(component, editMode, bindingContext);
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const gridRefs = useRef(new Map<string, HTMLDivElement>());
  const [targetColumn, setTargetColumn] = useState<string | null>(null);

  const {
    tabs,
    shownComponents,
    sectionsMode,
    tabsActive,
    selectTab,
    activeSection,
    sectionScroll,
    areaMode,
    areaEl,
    setAreaEl,
    areaPx,
    tabsSticky,
    setTabBar,
    tabBarTop,
    contextTop
  } = useColumnsSectionTabs(container, editMode, rootEl);
  const visibleComponents = useMemo(
    () => (sectionsMode ? leadingComponents(shownComponents, tabs) : sectionComponents(shownComponents, tabs, tabsActive)),
    [shownComponents, tabs, tabsActive, sectionsMode, editMode]
  );
  const placedOf = (list: ContainerComponent[]) =>
    !editMode && container.columnFlow === 'regions' ? list.filter(component => visibleToCurrentUser(component) && !isHiddenByBinding(component)) : list;
  const placedComponents = placedOf(visibleComponents);

  const { scrollerHeight, scrollerPadTop } = useStickyContextHeight(container, rootEl, areaMode, areaEl);
  const targetColumns = targetColumnCount(container);
  const gap = container.columnGap ?? DEFAULT_GAP;
  const stackGap = stackGapOf(container, gap);
  const minWidth = container.minColumnWidth ?? DEFAULT_MIN_WIDTH;
  const columns = useResponsiveColumnCount(rootEl, targetColumns, minWidth);

  const stackLayout = { container, columns, targetColumns, editMode };
  const columnSlots = useMemo<ColumnStack[]>(
    () => buildColumnStacks(stackLayout, visibleComponents, placedComponents),
    [visibleComponents, placedComponents, container.columnFlow, container.contextColumn, columns, targetColumns, editMode]
  );
  // "sections": each section is its own grid, so rows and regions stay per section.
  const sectionStacks = useMemo(
    () =>
      !sectionsMode
        ? []
        : tabs.map(tab => {
            const own = shownComponents.filter(component => component.properties?.sectionTab === tab.id);
            return { tab, stacks: buildColumnStacks(stackLayout, own, placedOf(own)), empty: own.length === 0 };
          }),
    [sectionsMode, tabs, shownComponents, container.columnFlow, container.contextColumn, columns, targetColumns, editMode, bindingContext]
  );

  const handleContainerClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      onContainerClick(container);
    },
    [onContainerClick, container]
  );

  /** Drag a tile into another column: it is taken out of `components` and inserted before the tile it was dropped on. */
  const moveColumn = useCallback(
    (componentId: string, column: number, spanWidth: number, previousId: string | null, section?: string, swapTargetId?: string | null) => {
      if (!onUpdateContainer) return;
      // "sections": dropped into another section - the widget moves to that tab ('' = the shared block above).
      const moved = container.components.find(item => item.id === componentId);
      const source =
        section !== undefined && moved && (moved.properties?.sectionTab || '') !== section
          ? {
              ...container,
              components: container.components.map(item =>
                item.id !== componentId ? item : { ...item, properties: { ...(item.properties || {}), sectionTab: section || undefined } }
              )
            }
          : container;
      const next = moveColumnItem(source, componentId, column, spanWidth, previousId, swapTargetId);
      if (next !== container.components) onUpdateContainer(container.id, { components: next });
    },
    [container, onUpdateContainer]
  );

  const handleColumnDrop = useCallback(
    (event: React.DragEvent, column: number, spanWidth: number, section?: string) => {
      setTargetColumn(null);
      if (!editMode) return;

      if (event.dataTransfer.getData('isNew') === 'true') {
        event.preventDefault();
        event.stopPropagation();
        onExternalDrop?.(event, container.id, section !== undefined ? section || undefined : tabs.length ? activeSection : undefined);
        return;
      }

      const componentId = draggedLayoutItem(event.dataTransfer, container.id);
      if (!componentId) return;
      event.preventDefault();
      event.stopPropagation();

      // The tile it lands before is the first one whose upper half is below the pointer.
      const tiles = Array.from((event.currentTarget as HTMLElement).querySelectorAll('[data-column-item]')) as HTMLElement[];
      const otherTiles = tiles.filter(tile => tile.dataset.columnItem !== componentId);
      const tilesAbove = otherTiles
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
        .find(tile => {
          const tileRect = tile.getBoundingClientRect();
          return event.clientY < tileRect.top + tileRect.height / 2;
        });
      const swapTargetId = tilesAbove?.getAttribute('data-column-item') ?? otherTiles[0]?.getAttribute('data-column-item') ?? null;
      moveColumn(componentId, column, spanWidth, tilesAbove?.getAttribute('data-column-item') ?? null, section, swapTargetId);
    },
    [container.id, editMode, onExternalDrop, moveColumn, tabs.length, activeSection]
  );

  const containerStyle: React.CSSProperties = {
    border: editMode ? (isSelected ? '1.5px solid var(--cs-accent)' : '1px solid var(--apb-border)') : 'none',
    borderRadius: 'var(--apb-radius)',
    backgroundColor: editMode ? 'var(--apb-surface)' : 'transparent',
    // edit: room above the first row for the section's tag and a tile's condition tab
    padding: editMode ? '26px 16px 16px' : '8px',
    marginBottom: editMode ? '16px' : '0',
    position: 'relative',
    width: '100%',
    minHeight: editMode ? '48px' : 'auto',
    transition: editMode ? 'border-color 0.15s ease' : 'none',
    ...(editMode || (container.collapsible && container.appearance === 'row') ? {} : appearanceStyle(container.appearance))
  };

  // Stable ref callbacks per grid: a new function per render would detach and re-attach the root on every render.
  const gridRefCallbacks = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const gridRef = (gridKey: string) => {
    let callback = gridRefCallbacks.current.get(gridKey);
    if (!callback) {
      callback = (el: HTMLDivElement | null) => {
        if (gridKey === 'main') setRootEl(el);
        if (el) gridRefs.current.set(gridKey, el);
        else gridRefs.current.delete(gridKey);
      };
      gridRefCallbacks.current.set(gridKey, callback);
    }
    return callback;
  };
  const cellContext: ColumnStackCellContext = {
    container,
    columns,
    gap,
    stackGap,
    editMode,
    dropTarget: targetColumn,
    setDropTarget: setTargetColumn,
    onColumnDrop: handleColumnDrop,
    contextTop,
    scrollerPadTop,
    scrollerHeight,
    gridElement: gridKey => gridRefs.current.get(gridKey),
    isHiddenByBinding,
    selectedComponentId,
    selectedComponentIds,
    onComponentSelect,
    onComponentSettingsClick,
    onDeleteComponent,
    onCloneComponent,
    onUpdateContainer,
    onUpdateComponent
  };
  /** One grid of stacks: the whole container, or (in "sections") the shared block or one section. */
  const renderGrid = (stacks: ColumnStack[], gridKey: string, section?: string) => {
    const main = gridKey === 'main';
    return (
      <div
        id={main ? `${container.id}-section` : undefined}
        role={main && tabs.length ? 'tabpanel' : undefined}
        aria-labelledby={main && tabs.length ? `${container.id}-tab-${tabs.findIndex(tab => tab.id === activeSection)}` : undefined}
        data-section-grid={main ? undefined : gridKey}
        ref={gridRef(gridKey)}
        style={
          {
            display: 'grid',
            gridTemplateColumns: (columns === targetColumns && columnTracks(container.columnWidths, columns)) || `repeat(${columns}, minmax(0, 1fr))`,
            // A tile spanning columns below single-column stacks must not push later stacks down a row.
            gridAutoFlow: 'row dense',
            gap: `${gap}px`,
            alignItems: container.columnFlow === 'rows' ? 'stretch' : 'start',
            ...(Number(container.tableViewportHeight) > 0
              ? { '--apb-grid-max-height': `${Math.max(100, Math.min(1200, Number(container.tableViewportHeight)))}px` }
              : {})
          } as React.CSSProperties
        }
      >
        {stacks.map(stack => (
          <ColumnStackCell
            key={
              stack.regional
                ? `region-${(stack.innerStart ?? stack.start) === 0 ? 'primary' : 'context'}`
                : `saeule-${stack.start}-${stack.spanWidth}-${stack.row ?? 'stack'}-${stack.tiles[0]?.id || ''}`
            }
            {...cellContext}
            stack={stack}
            gridKey={gridKey}
            section={section}
          />
        ))}
      </div>
    );
  };

  // The sticky tab bar covers what scrolls under it with the surface it sits on.
  const tabBarStyle: React.CSSProperties = {
    position: 'sticky',
    top: tabBarTop,
    zIndex: 25,
    background: editMode || container.appearance === 'card' ? 'var(--apb-surface, #ffffff)' : 'var(--apb-sticky-bg, var(--apb-surface, #ffffff))'
  };

  // 'area': the sections (or the tab's widgets) scroll inside their own box below the tab bar.
  const wrapArea = (inner: React.ReactNode) =>
    !areaMode ? (
      inner
    ) : (
      <div
        ref={setAreaEl}
        className="apb-section-area"
        data-section-area={container.id}
        tabIndex={-1}
        style={{ height: areaPx ?? undefined, minHeight: areaPx === null ? Math.max(120, Number(container.areaMinHeight) || 320) : undefined }}
      >
        {inner}
      </div>
    );

  const content = (
    <div
      className={`columns-container ${isSelected ? 'selected' : ''} ${editMode ? 'edit-mode' : 'preview-mode'}`}
      // Editor only (context menu target); the viewer keeps the markup of 174.
      data-container-id={editMode ? container.id : undefined}
      data-appearance={container.appearance || undefined}
      style={containerStyle}
      onClick={handleContainerClick}
    >
      {editMode && (
        <ColumnsContainerBadge
          container={container}
          columnCount={targetColumns}
          root={rootEl}
          onContainerSettings={onContainerSettings}
          onCloneContainer={onCloneContainer}
          onUpdateContainer={onUpdateContainer}
          onDeleteContainer={onDeleteContainer}
        />
      )}

      {tabs.length > 0 && (
        <ColumnsSectionTabBar
          containerId={container.id}
          tabs={tabs}
          activeSection={activeSection}
          sectionsMode={sectionsMode}
          sticky={tabsSticky}
          areaMode={areaMode}
          style={tabsSticky ? tabBarStyle : undefined}
          barRef={setTabBar}
          onSelectTab={selectTab}
          scrollToSection={sectionScroll.scrollToSection}
        />
      )}
      {wrapArea(
        sectionsMode ? (
          <div ref={setRootEl} className="apb-sections" data-sections={container.id}>
            {visibleComponents.length > 0 && renderGrid(columnSlots, 'lead', '')}
            {sectionStacks.map(({ tab, stacks, empty }) => {
              const label = resolveI18n(tab.label, t);
              return (
                <section
                  key={tab.id}
                  ref={sectionScroll.sectionRef(tab.id)}
                  data-section={tab.id}
                  id={`${container.id}-section-${tab.id}`}
                  className="apb-section"
                  aria-label={label}
                >
                  {container.sectionHeadings !== false && <h2 className="apb-section-heading">{label}</h2>}
                  {!sectionScroll.mounted.has(tab.id) ? (
                    <div className="apb-section-placeholder" aria-busy="true" />
                  ) : empty && editMode ? (
                    <div
                      className="apb-section-drop"
                      data-active={targetColumn === `drop:${tab.id}` ? 'true' : undefined}
                      onDragOver={event => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        setTargetColumn(`drop:${tab.id}`);
                      }}
                      onDragLeave={() => setTargetColumn(current => (current === `drop:${tab.id}` ? null : current))}
                      onDrop={event => handleColumnDrop(event, 0, columns, tab.id)}
                    >
                      {t('editor.sectionDropHint', { defaultValue: 'Drop widgets here - they belong to this section' })}
                    </div>
                  ) : (
                    renderGrid(stacks, `section:${tab.id}`, tab.id)
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          renderGrid(columnSlots, 'main')
        )
      )}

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
          <Columns size={48} style={{ marginBottom: '16px', opacity: 0.5 }} />
          <p style={{ fontSize: '14px', textAlign: 'center' }}>
            {t('editor.dropHereColumns', {
              defaultValue: 'Drop components here - they fill the columns from left to right'
            })}
          </p>
        </div>
      )}

      {editMode && <AddTileSlot containerId={container.id} sectionTab={tabs.length && !sectionsMode ? activeSection : undefined} />}
    </div>
  );

  if (editMode || !container.collapsible) return content;
  // appearance "row": a flat section with a divider (as in result views) instead of a framed box.
  const flat = container.appearance === 'row';
  return (
    <details
      style={
        flat ? { borderBottom: '1px solid var(--apb-border)' } : { margin: '8px', border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius)' }
      }
    >
      <summary
        style={
          flat
            ? { padding: '13px 0', cursor: 'pointer', fontSize: 14, fontWeight: 500 }
            : { padding: '12px 16px', cursor: 'pointer', fontSize: 14, fontWeight: 600 }
        }
      >
        {resolveI18n(container.disclosureTitle, t) || t('editor.details', { defaultValue: 'Details' })}
      </summary>
      {content}
    </details>
  );
};
