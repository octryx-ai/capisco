import React from 'react';
import type { Container, ContainerComponent } from '../../../types';
import { AbsoluteGridContainer } from '../AbsoluteGridContainer';
import { FreeGridContainer } from '../../../freegrid/FreeGridContainer';
import { isFreeGrid } from '../../../freegrid/model';
import { FullWidthContainer } from '../FullWidthContainer';
import { ColumnsContainer } from '../ColumnsContainer';
import { ConditionalContainer } from '../ConditionalContainer';
import { RepeatedContainer } from '../RepeatedContainer';
import { DrawerContainer, DrawerEditFrame, isDrawerContainer } from '../DrawerContainer';
import { StickyRegion, stickyNumber } from '../sticky/StickyStack';
import { collapseThreshold } from '../sticky/compactOnScroll';

/** The props every container layout receives from the canvas. */
export type CanvasContainerProps = {
  container: Container;
  onContainerClick: (container: Container | null) => void;
  onContainerSettings: (container: Container | null) => void;
  isSelected: boolean;
  onComponentSelect: (component: ContainerComponent | null, containerId: string | null, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteContainer: (containerId: string) => void;
  onCloneContainer: (containerId: string) => void;
  onDeleteComponent: (componentId: string, containerId: string) => void;
  onCloneComponent: (componentId: string, containerId: string) => void;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  editMode: boolean;
  onExternalDrop: (e: React.DragEvent<HTMLDivElement>, containerId: string, sectionTab?: string) => void;
};

interface PlacedContainerParams {
  layoutProps: CanvasContainerProps;
  onTidyLayout: (containerId: string) => void;
}

/** One page container: its layout, wrapped for repeat, visibility condition, drawer presentation and sticky placement. */
export const renderPlacedContainer = ({ layoutProps, onTidyLayout }: PlacedContainerParams) => {
  const { container, editMode } = layoutProps;
  const layoutType = container.layoutType || 'absolute-grid';

  const renderLayout = (key: string) =>
    isFreeGrid(container) ? (
      <FreeGridContainer key={key} {...layoutProps} />
    ) : layoutType === 'full-width' ? (
      <FullWidthContainer key={key} {...layoutProps} />
    ) : layoutType === 'columns' ? (
      <ColumnsContainer key={key} {...layoutProps} />
    ) : (
      <AbsoluteGridContainer key={key} {...layoutProps} onTidyLayout={onTidyLayout} />
    );

  const renderedContainer = container.repeatQuery ? (
    <RepeatedContainer key={container.id} container={container} editMode={editMode} render={renderLayout} />
  ) : (
    renderLayout(container.id)
  );

  const conditionalContainer =
    !editMode && container.visibleWhen ? (
      <ConditionalContainer key={container.id} when={container.visibleWhen}>
        {renderedContainer}
      </ConditionalContainer>
    ) : (
      renderedContainer
    );
  // presentation 'drawer': a side panel in the viewer (not in the flow), a marked block in the editor.
  const shownContainer = !isDrawerContainer(container) ? (
    conditionalContainer
  ) : editMode ? (
    <DrawerEditFrame key={container.id} container={container}>
      {conditionalContainer}
    </DrawerEditFrame>
  ) : (
    <DrawerContainer key={container.id} container={container}>
      {conditionalContainer}
    </DrawerContainer>
  );
  // container.sticky pins the block to the top/bottom edge while the page scrolls; not while editing, where it would cover the widgets.
  return !editMode && (container.sticky === 'top' || container.sticky === 'bottom') && !isDrawerContainer(container) ? (
    <StickyRegion
      key={container.id}
      id={container.id}
      edge={container.sticky}
      offset={stickyNumber(container.stickyOffset, 0, 0, 400)}
      zIndex={stickyNumber(container.stickyZ, 30, 1, 1000)}
      collapse={container.collapseOnScroll && container.sticky === 'top' ? { threshold: collapseThreshold(container.collapseThreshold) } : null}
    >
      {shownContainer}
    </StickyRegion>
  ) : (
    shownContainer
  );
};
