import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { showNotification } from '../utils';
import { createComponentInstance, SectionBlueprint, blueprintText } from '../constants/starterBlueprints';
import type { ComponentType, Container } from '../types';

const freshContainerId = () => `container-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/** Adds empty sections, quick-inserted widgets and section blueprints, then selects what was added. */
export const useWidgetInsertion = () => {
  const { t } = useTranslation();
  const {
    containerCount, addContainer, setContainers, updateContainer, selectContainer, selectComponent, toggleRightPanel,
  } = useAppBuilderStore(
    (state) => ({
      containerCount: state.containers.length,
      addContainer: state.addContainer,
      setContainers: state.setContainers,
      updateContainer: state.updateContainer,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      toggleRightPanel: state.toggleRightPanel,
    }),
    shallow
  );

  const handleAddEmptyContainer = useCallback(() => {
    const nextContainer: Container = {
      id: freshContainerId(),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: `Section ${containerCount + 1}`,
      columnCount: 2,
      columnWidths: '1,1',
      components: []
    };
    addContainer(nextContainer, { pushToHistory: true });
    selectContainer(nextContainer.id, { resetComponentSelection: true });
    toggleRightPanel(true);
  }, [containerCount, addContainer, selectContainer, toggleRightPanel]);

  const handleQuickInsertWidget = useCallback((componentDef: ComponentType) => {
    const state = useAppBuilderStore.getState();
    let targetContainer = state.containers.find((c) => c.id === state.selectedContainerId) || state.containers[0];
    if (!targetContainer) {
      const freshContainer: Container = {
        id: freshContainerId(),
        type: 'container',
        layout: 'columns',
        layoutType: 'columns',
        disclosureTitle: 'Section 1',
        columnCount: 3,
        columnWidths: '1,1,1',
        minColumnWidth: 200,
        components: []
      };
      addContainer(freshContainer, { pushToHistory: true });
      targetContainer = freshContainer;
    }
    const cols = Math.max(1, targetContainer.columnCount ?? 3);
    const nextCol = targetContainer.layoutType === 'columns' ? targetContainer.components.length % cols : 0;
    const newComp = createComponentInstance(componentDef.type, { column: nextCol });
    updateContainer(
      targetContainer.id,
      (current) => ({ ...current, components: [...current.components, newComp] }),
      { pushToHistory: true }
    );
    selectContainer(targetContainer.id, { resetComponentSelection: false });
    selectComponent({ containerId: targetContainer.id, componentId: newComp.id }, { replace: true });
    toggleRightPanel(true);
    showNotification(
      t('editor.widgetInserted', {
        defaultValue: 'Added {{name}} to {{section}}',
        name: componentDef.label,
        section: targetContainer.disclosureTitle || 'section'
      }),
      'info'
    );
  }, [addContainer, updateContainer, selectContainer, selectComponent, toggleRightPanel, t]);

  const handleInsertSectionBlueprint = useCallback((blueprint: SectionBlueprint) => {
    const built = blueprint.build();
    const state = useAppBuilderStore.getState();
    const idx = state.containers.findIndex((c) => c.id === state.selectedContainerId);
    const next = [...state.containers];
    if (idx >= 0) {
      next.splice(idx + 1, 0, built);
    } else {
      next.push(built);
    }
    setContainers(next, { pushToHistory: true, syncSelection: false });
    selectContainer(built.id, { resetComponentSelection: true });
    if (built.components[0]) {
      selectComponent({ containerId: built.id, componentId: built.components[0].id }, { replace: true });
    }
    toggleRightPanel(true);
    showNotification(
      t('editor.blueprintInserted', { defaultValue: 'Inserted {{name}}', name: blueprintText(t as any, blueprint, 'name') }),
      'success'
    );
  }, [setContainers, selectContainer, selectComponent, toggleRightPanel, t]);

  return { handleAddEmptyContainer, handleQuickInsertWidget, handleInsertSectionBlueprint };
};
