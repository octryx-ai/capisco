import React from 'react';
import { useTranslation } from 'react-i18next';
import { resolveI18n, isVisibleForRoles, getCurrentUserRoles, isVisibleForGroups, getCurrentUserGroups } from '../../../utils/textResolve';
import { getComponentModule } from '../../../modules/registry';
import type { Container, ContainerComponent } from '../../../types';
import { DEFAULT_HEIGHT } from './gridUnitMath';

interface StackedGridViewProps {
  container: Container;
  /** Measuring ref: as the window grows again the width must be tracked, else the container stays stacked. */
  containerRef: (node: HTMLDivElement | null) => void;
  style: React.CSSProperties;
  /** Editor tablet/phone preview: tiles stay selectable, positions are edited at desktop width. */
  simulated: boolean;
  isSelected: boolean;
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  onContainerClick: (container: Container) => void;
  onComponentSelect: (component: ContainerComponent, containerId: string) => void;
}

/** Narrow layout: the tiles stacked in reading order instead of absolute positions. */
export const StackedGridView: React.FC<StackedGridViewProps> = ({
  container,
  containerRef,
  style,
  simulated,
  isSelected,
  selectedComponentId,
  selectedComponentIds,
  onContainerClick,
  onComponentSelect
}) => {
  const { t } = useTranslation();
  const sortedComponents = [...container.components].sort(
    (a, b) => ((a.gridY ?? 0) - (b.gridY ?? 0)) || ((a.gridX ?? 0) - (b.gridX ?? 0))
  );
  return (
    <div
      ref={containerRef}
      style={style}
      data-container-id={container.id}
      className={simulated ? `absolute-grid-container is-simulated-stack ${isSelected ? 'selected' : ''}` : undefined}
      onClick={simulated ? (event) => { event.stopPropagation(); onContainerClick(container); } : undefined}
    >
      {simulated && (
        <p className="ab-stack-note">
          {t('editor.stackedPreviewNote', { defaultValue: 'Phone layout: tiles stack in reading order. Move and resize them at desktop width.' })}
        </p>
      )}
      {sortedComponents.map((component) => {
        const module = getComponentModule(component.type);
        if (!module) {
          return null;
        }
        if (!isVisibleForRoles(component.properties?.visibleRoles, getCurrentUserRoles())
            || !isVisibleForGroups(component.properties?.visibleGroups, getCurrentUserGroups())) {
          return null;
        }
        return (
          <div
            key={component.id}
            style={{
              width: '100%',
              height: component.gridHeight ?? DEFAULT_HEIGHT,
              marginBottom: '12px',
              position: 'relative',
              overflow: 'hidden'
            }}
            {...(simulated ? {
              'data-component-id': component.id,
              className: `ab-stack-item ${selectedComponentIds?.includes(component.id) || selectedComponentId === component.id ? 'is-selected' : ''}`,
              role: 'button',
              tabIndex: 0,
              'aria-label': resolveI18n(component.properties?.title, t) || component.type,
              onClick: (event: React.MouseEvent) => { event.stopPropagation(); onComponentSelect(component, container.id); },
              onKeyDown: (event: React.KeyboardEvent) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onComponentSelect(component, container.id); }
              }
            } : {})}
          >
            {module.render({ component, editMode: false })}
          </div>
        );
      })}
    </div>
  );
};
