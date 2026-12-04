import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { showNotification } from '../utils';
import { cloneContainerData } from '../components/canvas/Canvas';
import type { Container, ContainerComponent } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';

const freshId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Duplicate, copy/paste, delete and reorder for the selected widget(s) or section. */
export const useSelectionActions = (
  selectedComponents: SelectedComponentEntry[],
  selectedComponent: SelectedComponentEntry | null,
  selectedContainer: Container | null
) => {
  const { t } = useTranslation();
  // Studio clipboard that works across sections (Cmd/Ctrl+C / Cmd/Ctrl+V).
  const [clipboardWidget, setClipboardWidget] = useState<ContainerComponent | null>(null);
  const {
    containers, setContainers, updateContainer, removeContainer, clearSelection, selectContainer, selectComponent, toggleRightPanel,
  } = useAppBuilderStore(
    (state) => ({
      containers: state.containers,
      setContainers: state.setContainers,
      updateContainer: state.updateContainer,
      removeContainer: state.removeContainer,
      clearSelection: state.clearSelection,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      toggleRightPanel: state.toggleRightPanel,
    }),
    shallow
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedComponent) {
      const { containerId, component } = selectedComponent;
      const cloned: ContainerComponent = JSON.parse(JSON.stringify(component));
      cloned.id = freshId(component.type || 'widget');
      updateContainer(
        containerId,
        (current) => {
          const idx = current.components.findIndex((c) => c.id === component.id);
          const comps = [...current.components];
          comps.splice(idx >= 0 ? idx + 1 : comps.length, 0, cloned);
          return { ...current, components: comps };
        },
        { pushToHistory: true }
      );
      selectContainer(containerId, { resetComponentSelection: false });
      selectComponent({ containerId, componentId: cloned.id }, { replace: true });
      showNotification(t('editor.duplicated', { defaultValue: 'Widget duplicated' }), 'info');
      return;
    }
    if (selectedContainer) {
      const idx = containers.findIndex((c) => c.id === selectedContainer.id);
      const cloned = cloneContainerData(selectedContainer);
      cloned.disclosureTitle = `${selectedContainer.disclosureTitle || 'Section'} (copy)`;
      const next = [...containers];
      next.splice(idx >= 0 ? idx + 1 : next.length, 0, cloned);
      setContainers(next, { pushToHistory: true, syncSelection: false });
      selectContainer(cloned.id, { resetComponentSelection: true });
      showNotification(t('editor.sectionDuplicated', { defaultValue: 'Section duplicated' }), 'info');
    }
  }, [selectedComponent, selectedContainer, containers, updateContainer, setContainers, selectContainer, selectComponent, t]);

  const handleCopySelectedWidget = useCallback(() => {
    if (!selectedComponent) return;
    setClipboardWidget(JSON.parse(JSON.stringify(selectedComponent.component)));
    showNotification(
      t('editor.widgetCopied', { defaultValue: 'Copied widget ({{type}})', type: selectedComponent.component.type }),
      'info'
    );
  }, [selectedComponent, t]);

  const handlePasteWidget = useCallback(() => {
    if (!clipboardWidget) return;
    const target = selectedContainer || containers[0];
    if (!target) return;
    const pasted: ContainerComponent = JSON.parse(JSON.stringify(clipboardWidget));
    pasted.id = freshId(pasted.type || 'widget');
    updateContainer(
      target.id,
      (current) => ({ ...current, components: [...current.components, pasted] }),
      { pushToHistory: true }
    );
    selectContainer(target.id, { resetComponentSelection: false });
    selectComponent({ containerId: target.id, componentId: pasted.id }, { replace: true });
    toggleRightPanel(true);
    showNotification(t('editor.widgetPasted', { defaultValue: 'Widget pasted' }), 'info');
  }, [clipboardWidget, selectedContainer, containers, updateContainer, selectContainer, selectComponent, toggleRightPanel, t]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedComponents.length > 0) {
      const byContainer = new Map<string, Set<string>>();
      selectedComponents.forEach((sel) => {
        if (!byContainer.has(sel.containerId)) byContainer.set(sel.containerId, new Set());
        byContainer.get(sel.containerId)!.add(sel.component.id);
      });
      const updated = containers.map((c) => {
        const ids = byContainer.get(c.id);
        return ids ? { ...c, components: c.components.filter((comp) => !ids.has(comp.id)) } : c;
      });
      setContainers(updated, { pushToHistory: true, syncSelection: true });
      clearSelection();
      showNotification(t('editor.deleted', { defaultValue: 'Removed selection (⌘Z to undo)' }), 'info');
      return;
    }
    if (selectedContainer) {
      removeContainer(selectedContainer.id, { pushToHistory: true });
      clearSelection();
      showNotification(t('editor.sectionDeleted', { defaultValue: 'Section removed (⌘Z to undo)' }), 'info');
    }
  }, [selectedComponents, selectedContainer, containers, setContainers, removeContainer, clearSelection, t]);

  const handleMoveSelected = useCallback((delta: -1 | 1) => {
    if (selectedComponent) {
      const { containerId, component } = selectedComponent;
      updateContainer(
        containerId,
        (current) => {
          const idx = current.components.findIndex((c) => c.id === component.id);
          const target = idx + delta;
          if (idx < 0 || target < 0 || target >= current.components.length) return current;
          const comps = [...current.components];
          const [moved] = comps.splice(idx, 1);
          comps.splice(target, 0, moved);
          return { ...current, components: comps };
        },
        { pushToHistory: true }
      );
      return;
    }
    if (selectedContainer) {
      const idx = containers.findIndex((c) => c.id === selectedContainer.id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= containers.length) return;
      const next = [...containers];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      setContainers(next, { pushToHistory: true, syncSelection: true });
    }
  }, [selectedComponent, selectedContainer, containers, updateContainer, setContainers]);

  return {
    clipboardWidget,
    handleDuplicateSelected,
    handleCopySelectedWidget,
    handlePasteWidget,
    handleDeleteSelected,
    handleMoveSelected,
  };
};
