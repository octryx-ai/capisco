import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAppBuilderStore } from '../store';
import { resolveI18n } from '../utils/textResolve';
import type { StudioContextMenuState } from '../components/panels/StudioContextMenu';
import type { Container } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';

/**
 * Right-click handler for the canvas: selects the clicked widget or section and opens the studio context menu.
 * Falls back to the current selection; the code editor in split mode keeps the native menu.
 */
export const useCanvasContextMenu = ({
  enabled, selectedComponent, selectedContainer, setContextMenu,
}: {
  enabled: boolean;
  selectedComponent: SelectedComponentEntry | null;
  selectedContainer: Container | null;
  setContextMenu: (menu: StudioContextMenuState | null) => void;
}) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore((state) => state.containers);
  const selectContainer = useAppBuilderStore((state) => state.selectContainer);
  const selectComponent = useAppBuilderStore((state) => state.selectComponent);

  return (e: React.MouseEvent) => {
    if (!enabled) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('.ab-split-code-pane, .ab-code-studio, .ace_editor')) {
      return;
    }
    const openMenu = (targetKind: 'widget' | 'container', targetLabel: string, targetId: string) =>
      setContextMenu({ x: e.clientX, y: e.clientY, targetKind, targetLabel, targetId });

    const compEl = targetEl?.closest('[data-component-id]') as HTMLElement | null;
    const clickedCompId = compEl?.getAttribute('data-component-id');
    if (clickedCompId) {
      for (const cont of containers) {
        const found = cont.components.find((c) => c.id === clickedCompId);
        if (found) {
          e.preventDefault();
          selectContainer(cont.id, { resetComponentSelection: false });
          selectComponent({ containerId: cont.id, componentId: found.id }, { replace: true });
          openMenu('widget', resolveI18n(found.properties?.title, t) || found.type, found.id);
          return;
        }
      }
    }

    const contEl = targetEl?.closest('[data-container-id]') as HTMLElement | null;
    const clickedContId = contEl?.getAttribute('data-container-id');
    if (clickedContId) {
      const foundCont = containers.find((c) => c.id === clickedContId);
      if (foundCont) {
        e.preventDefault();
        selectContainer(foundCont.id, { resetComponentSelection: true });
        openMenu('container', resolveI18n(foundCont.disclosureTitle, t) || foundCont.layoutType || 'Section', foundCont.id);
        return;
      }
    }

    if (!selectedComponent && !selectedContainer) return;
    e.preventDefault();
    if (selectedComponent) {
      const { component } = selectedComponent;
      openMenu('widget', resolveI18n(component.properties?.title, t) || component.type, component.id);
    } else if (selectedContainer) {
      openMenu('container', resolveI18n(selectedContainer.disclosureTitle, t) || selectedContainer.layoutType || 'Section', selectedContainer.id);
    }
  };
};
