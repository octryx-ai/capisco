import { useState } from 'react';
import { useAppBuilderStore } from '../../../store';
import {
  dropWidgetOnTab,
  dropWidgetOnWidget,
  moveWidgetToSection,
  OutlineDragItem,
  reorderSection
} from './outlineDropMoves';

/** Drag state of the outline tree and the drop handlers for sections, tabs and widgets. */
export const useOutlineDragDrop = (activateSectionTab: (containerId: string, tabId: string) => void) => {
  const containers = useAppBuilderStore((s) => s.containers);
  const selectContainer = useAppBuilderStore((s) => s.selectContainer);
  const selectComponent = useAppBuilderStore((s) => s.selectComponent);
  const setContainers = useAppBuilderStore((s) => s.setContainers);

  const [dragItem, setDragItem] = useState<OutlineDragItem | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const selectMovedWidget = (containerId: string, componentId: string) => {
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent({ containerId, componentId }, { replace: true });
  };

  const handleDropOnTab = (targetContainerId: string, targetTabId: string) => {
    if (!dragItem || dragItem.kind !== 'widget') {
      setDropTargetKey(null);
      setDragItem(null);
      return;
    }
    setDropTargetKey(null);
    const result = dropWidgetOnTab(containers, dragItem, targetContainerId, targetTabId);
    if (!result) {
      setDragItem(null);
      return;
    }
    setContainers(result.containers, { pushToHistory: true, syncSelection: false });
    selectMovedWidget(targetContainerId, result.widgetId);
    if (targetTabId) activateSectionTab(targetContainerId, targetTabId);
    setDragItem(null);
  };

  const handleDropOnSection = (targetContainerId: string) => {
    if (!dragItem) return;
    setDropTargetKey(null);
    if (dragItem.kind === 'section' && dragItem.containerId !== targetContainerId) {
      const next = reorderSection(containers, dragItem.containerId, targetContainerId);
      if (next) setContainers(next, { pushToHistory: true, syncSelection: true });
    } else if (dragItem.kind === 'widget' && dragItem.containerId !== targetContainerId) {
      const result = moveWidgetToSection(containers, dragItem, targetContainerId);
      if (result) {
        setContainers(result.containers, { pushToHistory: true, syncSelection: false });
        selectMovedWidget(targetContainerId, result.widgetId);
      }
    }
    setDragItem(null);
  };

  const handleDropOnWidget = (targetContainerId: string, targetComponentId: string) => {
    if (!dragItem || dragItem.kind !== 'widget') {
      setDropTargetKey(null);
      setDragItem(null);
      return;
    }
    setDropTargetKey(null);
    if (dragItem.containerId === targetContainerId && dragItem.componentId === targetComponentId) {
      setDragItem(null);
      return;
    }
    const result = dropWidgetOnWidget(containers, dragItem, targetContainerId, targetComponentId);
    if (!result) {
      setDragItem(null);
      return;
    }
    setContainers(result.containers, { pushToHistory: true, syncSelection: false });
    selectMovedWidget(targetContainerId, result.widgetId);
    if (result.targetTabId) activateSectionTab(targetContainerId, result.targetTabId);
    setDragItem(null);
  };

  /** Removes the drop marker from `key` when the pointer leaves that row. */
  const clearDropTarget = (key: string) => setDropTargetKey((cur) => (cur === key ? null : cur));

  const endDrag = () => {
    setDragItem(null);
    setDropTargetKey(null);
  };

  return {
    dragItem,
    setDragItem,
    dropTargetKey,
    setDropTargetKey,
    clearDropTarget,
    endDrag,
    handleDropOnTab,
    handleDropOnSection,
    handleDropOnWidget
  };
};

export type OutlineDragDrop = ReturnType<typeof useOutlineDragDrop>;
