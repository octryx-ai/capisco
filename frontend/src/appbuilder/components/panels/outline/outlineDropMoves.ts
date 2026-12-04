import { Container, ContainerComponent } from '../../../types';
import { parseSectionTabs } from '../../canvas/sectionTabs';

export type OutlineDragItem =
  | { kind: 'section'; containerId: string }
  | { kind: 'widget'; containerId: string; componentId: string };

type WidgetDrag = Extract<OutlineDragItem, { kind: 'widget' }>;

const findWidget = (containers: Container[], drag: WidgetDrag): ContainerComponent | undefined =>
  containers.find((c) => c.id === drag.containerId)?.components.find((w) => w.id === drag.componentId);

/** Moves a widget into a section tab (appended when it changes section); null when the widget is gone. */
export const dropWidgetOnTab = (
  containers: Container[],
  drag: WidgetDrag,
  targetContainerId: string,
  targetTabId: string
): { containers: Container[]; widgetId: string } | null => {
  const moved = findWidget(containers, drag);
  if (!moved) return null;
  const updatedWidget: ContainerComponent = {
    ...moved,
    properties: { ...(moved.properties || {}), sectionTab: targetTabId || undefined }
  };
  const next = containers.map((c) => {
    if (drag.containerId === targetContainerId && c.id === targetContainerId) {
      return { ...c, components: c.components.map((w) => (w.id === moved.id ? updatedWidget : w)) };
    }
    if (c.id === drag.containerId) {
      return { ...c, components: c.components.filter((w) => w.id !== moved.id) };
    }
    if (c.id === targetContainerId) {
      return { ...c, components: [...c.components, updatedWidget] };
    }
    return c;
  });
  return { containers: next, widgetId: updatedWidget.id };
};

/** Moves a section to the position of another section; null when either is missing. */
export const reorderSection = (containers: Container[], fromId: string, toId: string): Container[] | null => {
  const fromIdx = containers.findIndex((c) => c.id === fromId);
  const toIdx = containers.findIndex((c) => c.id === toId);
  if (fromIdx < 0 || toIdx < 0) return null;
  const next = [...containers];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
};

/** Appends a widget to the end of another section; null when the widget is gone. */
export const moveWidgetToSection = (
  containers: Container[],
  drag: WidgetDrag,
  targetContainerId: string
): { containers: Container[]; widgetId: string } | null => {
  const comp = findWidget(containers, drag);
  if (!comp) return null;
  const next = containers.map((c) => {
    if (c.id === drag.containerId) {
      return { ...c, components: c.components.filter((w) => w.id !== comp.id) };
    }
    if (c.id === targetContainerId) {
      return { ...c, components: [...c.components, comp] };
    }
    return c;
  });
  return { containers: next, widgetId: comp.id };
};

/**
 * Inserts a widget before another widget, possibly in another section; it adopts the target's tab when the
 * target section has tabs. Returns null when the dragged widget is gone.
 */
export const dropWidgetOnWidget = (
  containers: Container[],
  drag: WidgetDrag,
  targetContainerId: string,
  targetComponentId: string
): { containers: Container[]; widgetId: string; targetTabId?: string } | null => {
  const moved = findWidget(containers, drag);
  if (!moved) return null;
  const targetContainer = containers.find((c) => c.id === targetContainerId);
  const targetComp = targetContainer?.components.find((w) => w.id === targetComponentId);
  const targetTabs = parseSectionTabs(targetContainer?.sectionTabs);
  const targetTabId = targetTabs.length > 0 ? targetComp?.properties?.sectionTab : undefined;
  const movedForTarget: ContainerComponent = targetTabs.length > 0 && moved.properties?.sectionTab !== targetTabId
    ? { ...moved, properties: { ...(moved.properties || {}), sectionTab: targetTabId } }
    : moved;
  const next = containers.map((c) => {
    if (drag.containerId === targetContainerId && c.id === targetContainerId) {
      const without = c.components.filter((w) => w.id !== moved.id);
      const idx = without.findIndex((w) => w.id === targetComponentId);
      without.splice(idx >= 0 ? idx : without.length, 0, movedForTarget);
      return { ...c, components: without };
    }
    if (c.id === drag.containerId) {
      return { ...c, components: c.components.filter((w) => w.id !== moved.id) };
    }
    if (c.id === targetContainerId) {
      const comps = [...c.components];
      const idx = comps.findIndex((w) => w.id === targetComponentId);
      comps.splice(idx >= 0 ? idx : comps.length, 0, movedForTarget);
      return { ...c, components: comps };
    }
    return c;
  });
  return { containers: next, widgetId: moved.id, targetTabId };
};
