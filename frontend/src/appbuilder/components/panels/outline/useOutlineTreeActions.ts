import React, { useState } from 'react';
import { Container, ContainerComponent } from '../../../types';
import { useAppBuilderStore } from '../../../store';
import { cloneContainerData } from '../../canvas/Canvas';
import { containerLabel } from './outlineLabels';

const cloneId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Selection, reordering, duplication, deletion and renaming of sections and widgets from the outline. */
export const useOutlineTreeActions = (
  activateSectionTab: (containerId: string, tabId: string) => void,
  t: any
) => {
  const containers = useAppBuilderStore((s) => s.containers);
  const selectContainer = useAppBuilderStore((s) => s.selectContainer);
  const selectComponent = useAppBuilderStore((s) => s.selectComponent);
  const toggleRightPanel = useAppBuilderStore((s) => s.toggleRightPanel);
  const setContainers = useAppBuilderStore((s) => s.setContainers);
  const removeContainer = useAppBuilderStore((s) => s.removeContainer);
  const updateContainer = useAppBuilderStore((s) => s.updateContainer);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const handleSelectContainer = (containerId: string) => {
    selectContainer(containerId, { resetComponentSelection: true });
    toggleRightPanel(true);
  };

  const handleSelectComponent = (containerId: string, componentId: string, e: React.MouseEvent, sectionTab?: string) => {
    e.stopPropagation();
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent(
      { containerId, componentId },
      { multi: e.shiftKey, toggle: e.metaKey || e.ctrlKey, replace: !e.shiftKey && !e.metaKey && !e.ctrlKey }
    );
    if (sectionTab) activateSectionTab(containerId, sectionTab);
    toggleRightPanel(true);
  };

  /** Keyboard selection of a single widget (Enter/Space on its row). */
  const openComponent = (containerId: string, componentId: string, sectionTab?: string) => {
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent({ containerId, componentId }, { replace: true });
    if (sectionTab) activateSectionTab(containerId, sectionTab);
    toggleRightPanel(true);
  };

  const quickInsertTarget = (containerId: string) => {
    selectContainer(containerId, { resetComponentSelection: true });
  };

  const moveContainer = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= containers.length) return;
    const next = [...containers];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setContainers(next, { pushToHistory: true, syncSelection: true });
  };

  const duplicateContainer = (container: Container, index: number) => {
    const cloned = cloneContainerData(container);
    cloned.disclosureTitle = `${containerLabel(container, t) || 'Section'} (copy)`;
    const next = [...containers];
    next.splice(index + 1, 0, cloned);
    setContainers(next, { pushToHistory: true, syncSelection: false });
    selectContainer(cloned.id, { resetComponentSelection: true });
    toggleRightPanel(true);
  };

  const deleteContainer = (containerId: string) => {
    removeContainer(containerId, { pushToHistory: true });
  };

  const moveComponent = (containerId: string, compId: string, delta: -1 | 1) => {
    updateContainer(
      containerId,
      (current) => {
        const idx = current.components.findIndex((c) => c.id === compId);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= current.components.length) return current;
        const comps = [...current.components];
        const [moved] = comps.splice(idx, 1);
        comps.splice(target, 0, moved);
        return { ...current, components: comps };
      },
      { pushToHistory: true }
    );
  };

  const duplicateComponent = (containerId: string, comp: ContainerComponent) => {
    const cloned: ContainerComponent = JSON.parse(JSON.stringify(comp));
    cloned.id = cloneId(comp.type || 'widget');
    updateContainer(
      containerId,
      (current) => {
        const idx = current.components.findIndex((c) => c.id === comp.id);
        const comps = [...current.components];
        comps.splice(idx >= 0 ? idx + 1 : comps.length, 0, cloned);
        return { ...current, components: comps };
      },
      { pushToHistory: true }
    );
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent({ containerId, componentId: cloned.id }, { replace: true });
    toggleRightPanel(true);
  };

  const deleteComponent = (containerId: string, componentId: string) => {
    updateContainer(
      containerId,
      (current) => ({
        ...current,
        components: current.components.filter((item) => item.id !== componentId)
      }),
      { pushToHistory: true }
    );
  };

  const startRename = (containerId: string, label: string) => {
    setRenamingId(containerId);
    setRenameDraft(label);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
  };

  const commitRename = (containerId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      updateContainer(containerId, { disclosureTitle: trimmed }, { pushToHistory: true });
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  return {
    handleSelectContainer,
    handleSelectComponent,
    openComponent,
    quickInsertTarget,
    moveContainer,
    duplicateContainer,
    deleteContainer,
    moveComponent,
    duplicateComponent,
    deleteComponent,
    renamingId,
    renameDraft,
    setRenameDraft,
    startRename,
    cancelRename,
    commitRename
  };
};

export type OutlineTreeActions = ReturnType<typeof useOutlineTreeActions>;
